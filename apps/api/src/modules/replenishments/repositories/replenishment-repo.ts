import { and, asc, eq } from "drizzle-orm";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransactionResult } from "@/infrastructure/database/transaction.js";
import { generateShortCode } from "@/infrastructure/short-code.js";
import { branches } from "../../branches/schema/branches.js";
import { categories } from "../../categories/schema/categories.js";
import { inventoryCountItems } from "../../inventory/schema/inventory.js";
import { DrizzleReceiptRepo } from "../../receipts/repositories/receipt-repo.js";
import { shipmentItems, shipments } from "../../shipments/schema/shipments.js";
import { suppliers } from "../../suppliers/schema/suppliers.js";
import { quantityInBase } from "../../supplies/entities/entry-unit.js";
import { entryUnitOf } from "../../supplies/repositories/supply-repo.js";
import { supplies, supplySuppliers } from "../../supplies/schema/supplies.js";
import { units } from "../../units/schema/units.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";
import { users } from "../../users/schema/users.js";
import {
  ActiveSupplyNotFoundError,
  ActiveUsagePurposeNotFoundError,
  checkAdjustable,
  checkDraft,
  checkSubmittable,
  lineTotal,
  ReplenishmentItemNotFoundError,
  ReplenishmentNotFoundError,
  ShipmentAlreadyExistsError,
  supplierFor,
  type ReplenishmentDetail,
} from "../entities/replenishment.js";
import type {
  AddItemError,
  AdjustItemTotalError,
  DraftChangeError,
  NewReplenishmentItem,
  ReplenishmentItemChanges,
  ReplenishmentRepo,
  SubmitError,
  UpdateItemError,
} from "../interfaces/replenishment-repo.js";
import { replenishmentRequestItems, replenishmentRequests } from "../schema/replenishments.js";

export class DrizzleReplenishmentRepo implements ReplenishmentRepo {
  constructor(private readonly conn: Executor) {}

  async findSubmitted() {
    const rows = await this.conn
      .select({
        id: replenishmentRequests.id,
        requestNumber: replenishmentRequests.requestNumber,
        branch: { id: branches.id, name: branches.name },
        requestedBy: { id: users.id, userName: users.userName },
        submittedAt: replenishmentRequests.submittedAt,
        createdAt: replenishmentRequests.createdAt,
      })
      .from(replenishmentRequests)
      .innerJoin(branches, eq(replenishmentRequests.branchId, branches.id))
      .innerJoin(users, eq(replenishmentRequests.requestedBy, users.id))
      .where(eq(replenishmentRequests.status, "submitted"))
      .orderBy(asc(replenishmentRequests.submittedAt), asc(replenishmentRequests.createdAt));
    return rows.map((row) => ({ ...row, status: "submitted" as const }));
  }

  async findDrafts() {
    const rows = await this.conn
      .select({
        id: replenishmentRequests.id,
        requestNumber: replenishmentRequests.requestNumber,
        inventoryCountId: replenishmentRequests.inventoryCountId,
        branch: { id: branches.id, name: branches.name },
        requestedBy: { id: users.id, userName: users.userName },
        createdAt: replenishmentRequests.createdAt,
        updatedAt: replenishmentRequests.updatedAt,
      })
      .from(replenishmentRequests)
      .innerJoin(branches, eq(replenishmentRequests.branchId, branches.id))
      .innerJoin(users, eq(replenishmentRequests.requestedBy, users.id))
      .where(eq(replenishmentRequests.status, "draft"))
      .orderBy(asc(replenishmentRequests.createdAt));
    return rows.map((row) => ({ ...row, status: "draft" as const }));
  }

  findById(id: string) {
    return findReplenishment(this.conn, id);
  }

  updateNotes(
    id: string,
    notes: string | null,
  ): Promise<Result<ReplenishmentDetail, DraftChangeError>> {
    return inTransactionResult<ReplenishmentDetail, DraftChangeError>(this.conn, async (tx) => {
      const draft = await lockDraft(tx, id);
      if (draft.isErr()) return draft;
      await tx
        .update(replenishmentRequests)
        .set({ notes, updatedAt: new Date() })
        .where(eq(replenishmentRequests.id, id));
      return Ok((await findReplenishment(tx, id))!);
    });
  }

  addItem(
    id: string,
    item: NewReplenishmentItem,
  ): Promise<Result<ReplenishmentDetail, AddItemError>> {
    return inTransactionResult<ReplenishmentDetail, AddItemError>(this.conn, async (tx) => {
      const draft = await lockDraft(tx, id);
      if (draft.isErr()) return draft;

      const [supply] = await tx
        .select({ id: supplies.id, unitCost: supplies.unitCost })
        .from(supplies)
        .where(and(eq(supplies.id, item.supplyId), eq(supplies.active, true)));
      if (!supply) return Err(new ActiveSupplyNotFoundError());
      if (!(await usagePurposeActive(tx, item.usagePurposeId))) {
        return Err(new ActiveUsagePurposeNotFoundError());
      }

      const supplierId = supplierFor(item.supplierId, await supplierIdsOf(tx, supply.id));
      if (supplierId.isErr()) return supplierId;
      const entry = await entryUnitOf(tx, supply.id, item.unitId);
      if (entry.isErr()) return entry;
      const requestedQuantity = quantityInBase(item.requestedQuantity, entry.unwrap());
      const total = lineTotal(requestedQuantity, supply.unitCost);
      if (total.isErr()) return total;

      await tx.insert(replenishmentRequestItems).values({
        replenishmentRequestId: id,
        supplyId: supply.id,
        usagePurposeId: item.usagePurposeId,
        supplierId: supplierId.unwrap(),
        suggestedQuantity: null,
        requestedQuantity,
        ...entry.unwrap(),
        fulfilledQuantity: 0,
        unitCost: supply.unitCost,
        lineTotal: total.unwrap(),
      });
      await touch(tx, id);
      return Ok((await findReplenishment(tx, id))!);
    });
  }

  updateItem(
    id: string,
    itemId: string,
    changes: ReplenishmentItemChanges,
  ): Promise<Result<ReplenishmentDetail, UpdateItemError>> {
    return inTransactionResult<ReplenishmentDetail, UpdateItemError>(this.conn, async (tx) => {
      const draft = await lockDraft(tx, id);
      if (draft.isErr()) return draft;

      const [item] = await tx
        .select()
        .from(replenishmentRequestItems)
        .where(
          and(
            eq(replenishmentRequestItems.id, itemId),
            eq(replenishmentRequestItems.replenishmentRequestId, id),
          ),
        );
      if (!item) return Err(new ReplenishmentItemNotFoundError());

      if (
        changes.usagePurposeId !== undefined &&
        !(await usagePurposeActive(tx, changes.usagePurposeId))
      ) {
        return Err(new ActiveUsagePurposeNotFoundError());
      }

      // A new quantity comes in the unit given with it (the base unit when none is given).
      let quantity: { requestedQuantity: number; entryUnitId?: string | null } = {
        requestedQuantity: item.requestedQuantity,
      };
      if (changes.requestedQuantity !== undefined) {
        const entry = await entryUnitOf(tx, item.supplyId, changes.unitId);
        if (entry.isErr()) return entry;
        quantity = {
          requestedQuantity: quantityInBase(changes.requestedQuantity, entry.unwrap()),
          ...entry.unwrap(),
        };
      }

      let supplierId = item.supplierId;
      if (changes.supplierId !== undefined) {
        const chosen = supplierFor(changes.supplierId, await supplierIdsOf(tx, item.supplyId));
        if (chosen.isErr()) return chosen;
        supplierId = chosen.unwrap();
      }

      const total = lineTotal(quantity.requestedQuantity, item.unitCost);
      if (total.isErr()) return total;

      await tx
        .update(replenishmentRequestItems)
        .set({
          ...quantity,
          usagePurposeId: changes.usagePurposeId ?? item.usagePurposeId,
          supplierId,
          lineTotal: total.unwrap(),
        })
        .where(eq(replenishmentRequestItems.id, itemId));
      await touch(tx, id);
      return Ok((await findReplenishment(tx, id))!);
    });
  }

  deleteItem(
    id: string,
    itemId: string,
  ): Promise<Result<ReplenishmentDetail, DraftChangeError | ReplenishmentItemNotFoundError>> {
    return inTransactionResult<
      ReplenishmentDetail,
      DraftChangeError | ReplenishmentItemNotFoundError
    >(this.conn, async (tx) => {
      const draft = await lockDraft(tx, id);
      if (draft.isErr()) return draft;
      const [deleted] = await tx
        .delete(replenishmentRequestItems)
        .where(
          and(
            eq(replenishmentRequestItems.id, itemId),
            eq(replenishmentRequestItems.replenishmentRequestId, id),
          ),
        )
        .returning({ id: replenishmentRequestItems.id });
      if (!deleted) return Err(new ReplenishmentItemNotFoundError());
      await touch(tx, id);
      return Ok((await findReplenishment(tx, id))!);
    });
  }

  adjustItemTotal(
    id: string,
    itemId: string,
    total: number,
  ): Promise<Result<ReplenishmentDetail, AdjustItemTotalError>> {
    return inTransactionResult<ReplenishmentDetail, AdjustItemTotalError>(this.conn, async (tx) => {
      const [request] = await tx
        .select({ status: replenishmentRequests.status })
        .from(replenishmentRequests)
        .where(eq(replenishmentRequests.id, id))
        .for("update");
      if (!request) return Err(new ReplenishmentNotFoundError());
      const adjustable = checkAdjustable(request);
      if (adjustable.isErr()) return adjustable;

      const [updated] = await tx
        .update(replenishmentRequestItems)
        .set({ lineTotal: total, lineTotalAdjustedAt: new Date() })
        .where(
          and(
            eq(replenishmentRequestItems.id, itemId),
            eq(replenishmentRequestItems.replenishmentRequestId, id),
          ),
        )
        .returning({ id: replenishmentRequestItems.id });
      if (!updated) return Err(new ReplenishmentItemNotFoundError());
      await touch(tx, id);
      return Ok((await findReplenishment(tx, id))!);
    });
  }

  submit(
    id: string,
    actorId: string,
    businessDate: string,
  ): Promise<Result<ReplenishmentDetail, SubmitError>> {
    return inTransactionResult<ReplenishmentDetail, SubmitError>(this.conn, async (tx) => {
      const draft = await lockDraft(tx, id);
      if (draft.isErr()) return draft;
      const items = await tx
        .select({
          id: replenishmentRequestItems.id,
          supplyId: replenishmentRequestItems.supplyId,
          requestedQuantity: replenishmentRequestItems.requestedQuantity,
        })
        .from(replenishmentRequestItems)
        .where(eq(replenishmentRequestItems.replenishmentRequestId, id));
      const submittable = checkSubmittable(items);
      if (submittable.isErr()) return submittable;

      const submittedAt = new Date();
      await tx
        .update(replenishmentRequests)
        .set({ status: "submitted", submittedAt, updatedAt: submittedAt })
        .where(eq(replenishmentRequests.id, id));
      const submitted = (await findReplenishment(tx, id))!;

      // The warehouse ships everything that was asked for, straight away.
      const [shipment] = await tx
        .insert(shipments)
        .values({
          shipmentNumber: generateShortCode(),
          branchId: draft.unwrap().branchId,
          replenishmentRequestId: id,
          status: "dispatched",
          preparedBy: actorId,
          dispatchedBy: actorId,
          preparedAt: submittedAt,
          dispatchedAt: submittedAt,
        })
        .onConflictDoNothing({ target: shipments.replenishmentRequestId })
        .returning({ id: shipments.id });
      if (!shipment) return Err(new ShipmentAlreadyExistsError());
      await tx.insert(shipmentItems).values(
        items.map((item) => ({
          shipmentId: shipment.id,
          supplyId: item.supplyId,
          replenishmentRequestItemId: item.id,
          plannedQuantity: item.requestedQuantity,
          shippedQuantity: item.requestedQuantity,
        })),
      );

      // And the branch starts receiving it on the day it was ordered for.
      const receipt = await new DrizzleReceiptRepo(tx).createFromShipment(shipment.id, actorId, {
        businessDate,
      });
      if (receipt.isErr()) return Err(receipt.unwrapErr() as SubmitError);
      return Ok(submitted);
    });
  }
}

/** Locks a request and checks it is a draft. */
async function lockDraft(
  tx: Executor,
  id: string,
): Promise<Result<{ branchId: string }, DraftChangeError>> {
  const [request] = await tx
    .select({ branchId: replenishmentRequests.branchId, status: replenishmentRequests.status })
    .from(replenishmentRequests)
    .where(eq(replenishmentRequests.id, id))
    .for("update");
  if (!request) return Err(new ReplenishmentNotFoundError());
  const isDraft = checkDraft(request);
  return isDraft.isErr() ? isDraft : Ok(request);
}

function touch(tx: Executor, id: string) {
  return tx
    .update(replenishmentRequests)
    .set({ updatedAt: new Date() })
    .where(eq(replenishmentRequests.id, id));
}

async function usagePurposeActive(tx: Executor, id: string) {
  const [purpose] = await tx
    .select({ id: usagePurposes.id })
    .from(usagePurposes)
    .where(and(eq(usagePurposes.id, id), eq(usagePurposes.active, true)));
  return purpose !== undefined;
}

/** The article's suppliers, ordered by name. */
async function supplierIdsOf(tx: Executor, supplyId: string) {
  const rows = await tx
    .select({ id: suppliers.id })
    .from(supplySuppliers)
    .innerJoin(suppliers, eq(supplySuppliers.supplierId, suppliers.id))
    .where(eq(supplySuppliers.supplyId, supplyId))
    .orderBy(asc(suppliers.name));
  return rows.map((row) => row.id);
}

async function findReplenishment(
  conn: Executor,
  id: string,
): Promise<ReplenishmentDetail | undefined> {
  const [request] = await conn
    .select({
      id: replenishmentRequests.id,
      requestNumber: replenishmentRequests.requestNumber,
      inventoryCountId: replenishmentRequests.inventoryCountId,
      status: replenishmentRequests.status,
      branch: { id: branches.id, name: branches.name },
      requestedBy: { id: users.id, userName: users.userName },
      submittedAt: replenishmentRequests.submittedAt,
      notes: replenishmentRequests.notes,
      createdAt: replenishmentRequests.createdAt,
      updatedAt: replenishmentRequests.updatedAt,
    })
    .from(replenishmentRequests)
    .innerJoin(branches, eq(replenishmentRequests.branchId, branches.id))
    .innerJoin(users, eq(replenishmentRequests.requestedBy, users.id))
    .where(eq(replenishmentRequests.id, id));
  if (!request) return undefined;

  const items = await conn
    .select({
      id: replenishmentRequestItems.id,
      supply: { id: supplies.id, sku: supplies.sku, name: supplies.name },
      category: { id: categories.id, name: categories.name },
      unit: { id: units.id, name: units.name, symbol: units.symbol },
      usagePurposeId: replenishmentRequestItems.usagePurposeId,
      usagePurposeName: usagePurposes.name,
      supplierId: suppliers.id,
      supplierName: suppliers.name,
      existenceQuantity: inventoryCountItems.closingQuantity,
      suggestedQuantity: replenishmentRequestItems.suggestedQuantity,
      requestedQuantity: replenishmentRequestItems.requestedQuantity,
      fulfilledQuantity: replenishmentRequestItems.fulfilledQuantity,
      entryUnitId: replenishmentRequestItems.entryUnitId,
      entryUnitBaseQuantity: replenishmentRequestItems.entryUnitBaseQuantity,
      unitCost: replenishmentRequestItems.unitCost,
      lineTotal: replenishmentRequestItems.lineTotal,
      lineTotalAdjustedAt: replenishmentRequestItems.lineTotalAdjustedAt,
      createdAt: replenishmentRequestItems.createdAt,
    })
    .from(replenishmentRequestItems)
    .innerJoin(supplies, eq(replenishmentRequestItems.supplyId, supplies.id))
    .innerJoin(categories, eq(supplies.categoryId, categories.id))
    .innerJoin(units, eq(supplies.unitId, units.id))
    .innerJoin(usagePurposes, eq(replenishmentRequestItems.usagePurposeId, usagePurposes.id))
    .leftJoin(suppliers, eq(replenishmentRequestItems.supplierId, suppliers.id))
    .leftJoin(
      inventoryCountItems,
      and(
        eq(inventoryCountItems.inventoryCountId, request.inventoryCountId),
        eq(inventoryCountItems.supplyId, replenishmentRequestItems.supplyId),
      ),
    )
    .where(eq(replenishmentRequestItems.replenishmentRequestId, id))
    .orderBy(asc(supplies.name), asc(replenishmentRequestItems.createdAt));

  return {
    ...request,
    items: items.map(({ supplierId, supplierName, ...item }) => ({
      ...item,
      supplier: supplierId && supplierName ? { id: supplierId, name: supplierName } : null,
    })),
  };
}
