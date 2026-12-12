import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransactionResult } from "@/infrastructure/database/transaction.js";
import { generateShortCode } from "@/infrastructure/short-code.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import { branches } from "../../branches/schema/branches.js";
import { InventoryDayClosedError } from "../../inventory/entities/inventory-day.js";
import { inventoryDays, inventoryMovements } from "../../inventory/schema/inventory.js";
import {
  replenishmentRequestItems,
  replenishmentRequests,
} from "../../replenishments/schema/replenishments.js";
import { shipmentItems, shipments } from "../../shipments/schema/shipments.js";
import { quantityInBase } from "../../supplies/entities/entry-unit.js";
import { entryUnitOf } from "../../supplies/repositories/supply-repo.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";
import { users } from "../../users/schema/users.js";
import {
  AssigneeNotFoundError,
  changeIncident,
  checkAssignee,
  IncidentNotFoundError,
  type Incident,
  type IncidentChanges,
} from "../entities/incident.js";
import {
  acceptedQuantity,
  checkCompletable,
  checkInProgress,
  checkReceivable,
  ReceiptAlreadyExistsError,
  ReceiptItemNotFoundError,
  ReceiptNotFoundError,
  receivedAmount,
  ShipmentNotFoundError,
  type ReceiptDetail,
} from "../entities/receipt.js";
import type {
  ChangeReceiptError,
  CheckReceiptItemError,
  CompleteReceiptError,
  CreateIncidentError,
  CreateReceiptError,
  IncidentFilters,
  NewIncident,
  NewReceipt,
  ReceiptFilters,
  ReceiptItemCheck,
  ReceiptRepo,
  UpdateIncidentError,
} from "../interfaces/receipt-repo.js";
import { incidents, receiptItems, receipts } from "../schema/receipts.js";

const receivers = alias(users, "receivers");
const assignees = alias(users, "assignees");
const resolvers = alias(users, "resolvers");

export class DrizzleReceiptRepo implements ReceiptRepo {
  constructor(private readonly conn: Executor) {}

  async findAll(filters: ReceiptFilters) {
    const rows = await this.conn
      .select({ id: receipts.id })
      .from(receipts)
      .where(
        and(
          filters.status ? eq(receipts.status, filters.status) : undefined,
          filters.branchId ? eq(receipts.branchId, filters.branchId) : undefined,
        ),
      )
      .orderBy(asc(receipts.createdAt));
    const details = [];
    for (const row of rows) details.push(await findReceipt(this.conn, row.id));
    return details.filter((receipt) => receipt !== undefined);
  }

  findById(id: string) {
    return findReceipt(this.conn, id);
  }

  createFromShipment(
    shipmentId: string,
    actorId: string,
    receipt: NewReceipt,
    viewer?: BranchViewer,
  ): Promise<Result<ReceiptDetail, CreateReceiptError>> {
    return inTransactionResult<ReceiptDetail, CreateReceiptError>(this.conn, async (tx) => {
      const [shipment] = await tx
        .select({ id: shipments.id, branchId: shipments.branchId, status: shipments.status })
        .from(shipments)
        .where(eq(shipments.id, shipmentId))
        .for("update");
      if (!shipment) return Err(new ShipmentNotFoundError());
      const receivable = checkReceivable(shipment, viewer);
      if (receivable.isErr()) return receivable;

      const [existing] = await tx
        .select({ id: receipts.id })
        .from(receipts)
        .where(eq(receipts.shipmentId, shipmentId));
      if (existing) return Err(new ReceiptAlreadyExistsError());

      const day = await openDay(tx, shipment.branchId, receipt.businessDate, actorId);
      if (!day)
        return Err(new InventoryDayClosedError("Receipt date belongs to a closed inventory day"));

      const [created] = await tx
        .insert(receipts)
        .values({
          receiptNumber: generateShortCode(),
          shipmentId,
          inventoryDayId: day.id,
          branchId: shipment.branchId,
          status: "in_progress",
          receivedBy: actorId,
          startedAt: new Date(),
          notes: receipt.notes ?? null,
        })
        .onConflictDoNothing({ target: receipts.shipmentId })
        .returning();
      if (!created) return Err(new ReceiptAlreadyExistsError());

      const sentItems = await tx
        .select({
          id: shipmentItems.id,
          supplyId: shipmentItems.supplyId,
          shippedQuantity: shipmentItems.shippedQuantity,
          entryUnitId: replenishmentRequestItems.entryUnitId,
          entryUnitBaseQuantity: replenishmentRequestItems.entryUnitBaseQuantity,
          unitPriceAtReceipt: replenishmentRequestItems.unitCost,
        })
        .from(shipmentItems)
        .innerJoin(
          replenishmentRequestItems,
          eq(shipmentItems.replenishmentRequestItemId, replenishmentRequestItems.id),
        )
        .where(eq(shipmentItems.shipmentId, shipmentId));
      const rows = [];
      for (const item of sentItems) {
        const amount = receivedAmount(0, item.unitPriceAtReceipt);
        if (amount.isErr()) return amount;
        rows.push({
          receiptId: created.id,
          shipmentItemId: item.id,
          supplyId: item.supplyId,
          expectedQuantity: item.shippedQuantity,
          receivedQuantity: 0,
          // Receive in the unit the order was placed in, by default.
          entryUnitId: item.entryUnitId,
          entryUnitBaseQuantity: item.entryUnitBaseQuantity,
          unitPriceAtReceipt: item.unitPriceAtReceipt,
          receivedAmount: amount.unwrap(),
          condition: "good" as const,
        });
      }
      if (rows.length > 0) await tx.insert(receiptItems).values(rows);
      return Ok((await findReceipt(tx, created.id))!);
    });
  }

  updateNotes(
    id: string,
    notes: string | null,
  ): Promise<Result<ReceiptDetail, ChangeReceiptError>> {
    return inTransactionResult<ReceiptDetail, ChangeReceiptError>(this.conn, async (tx) => {
      const locked = await lockInProgress(tx, id);
      if (locked.isErr()) return locked;
      await tx.update(receipts).set({ notes, updatedAt: new Date() }).where(eq(receipts.id, id));
      return Ok((await findReceipt(tx, id))!);
    });
  }

  checkItem(
    id: string,
    itemId: string,
    check: ReceiptItemCheck,
  ): Promise<Result<ReceiptDetail, CheckReceiptItemError>> {
    return inTransactionResult<ReceiptDetail, CheckReceiptItemError>(this.conn, async (tx) => {
      const locked = await lockInProgress(tx, id);
      if (locked.isErr()) return locked;

      const [item] = await tx
        .select()
        .from(receiptItems)
        .where(and(eq(receiptItems.id, itemId), eq(receiptItems.receiptId, id)));
      if (!item) return Err(new ReceiptItemNotFoundError());

      const entry = await entryUnitOf(tx, item.supplyId, check.unitId);
      if (entry.isErr()) return entry;
      const receivedQuantity = quantityInBase(check.receivedQuantity, entry.unwrap());
      const amount = receivedAmount(receivedQuantity, item.unitPriceAtReceipt);
      if (amount.isErr()) return amount;

      await tx
        .update(receiptItems)
        .set({
          receivedQuantity,
          ...entry.unwrap(),
          receivedAmount: amount.unwrap(),
          condition: check.condition,
          checkedAt: new Date(),
        })
        .where(eq(receiptItems.id, itemId));
      await tx.update(receipts).set({ updatedAt: new Date() }).where(eq(receipts.id, id));
      return Ok((await findReceipt(tx, id))!);
    });
  }

  complete(id: string): Promise<Result<ReceiptDetail, CompleteReceiptError>> {
    return inTransactionResult<ReceiptDetail, CompleteReceiptError>(this.conn, async (tx) => {
      const locked = await lockInProgress(tx, id);
      if (locked.isErr()) return locked;
      const receipt = locked.unwrap();

      const [day] = await tx
        .select({ status: inventoryDays.status })
        .from(inventoryDays)
        .where(eq(inventoryDays.id, receipt.inventoryDayId))
        .for("update");
      const items = await tx
        .select({
          supplyId: receiptItems.supplyId,
          receivedQuantity: receiptItems.receivedQuantity,
          condition: receiptItems.condition,
          checkedAt: receiptItems.checkedAt,
          requestItemId: shipmentItems.replenishmentRequestItemId,
        })
        .from(receiptItems)
        .innerJoin(shipmentItems, eq(receiptItems.shipmentItemId, shipmentItems.id))
        .where(eq(receiptItems.receiptId, id));
      const completable = checkCompletable(day?.status, items);
      if (completable.isErr()) return completable;

      const completedAt = new Date();
      await tx
        .update(receipts)
        .set({ status: "completed", completedAt, updatedAt: completedAt })
        .where(eq(receipts.id, id));

      for (const item of items) {
        await tx
          .update(replenishmentRequestItems)
          .set({ fulfilledQuantity: acceptedQuantity(item) })
          .where(eq(replenishmentRequestItems.id, item.requestItemId));
      }

      const stockRows = items
        .filter((item) => acceptedQuantity(item) > 0)
        .map((item) => ({
          branchId: receipt.branchId,
          supplyId: item.supplyId,
          kind: "receipt_in" as const,
          quantity: item.receivedQuantity,
          referenceId: id,
        }));
      if (stockRows.length > 0) await tx.insert(inventoryMovements).values(stockRows);

      const [shipment] = await tx
        .update(shipments)
        .set({ status: "delivered", updatedAt: completedAt })
        .where(and(eq(shipments.id, receipt.shipmentId), eq(shipments.status, "dispatched")))
        .returning({ replenishmentRequestId: shipments.replenishmentRequestId });
      const requestId =
        shipment?.replenishmentRequestId ??
        (
          await tx
            .select({ replenishmentRequestId: shipments.replenishmentRequestId })
            .from(shipments)
            .where(eq(shipments.id, receipt.shipmentId))
        )[0]?.replenishmentRequestId;
      if (requestId) {
        await tx
          .update(replenishmentRequests)
          .set({ status: "fulfilled", updatedAt: completedAt })
          .where(eq(replenishmentRequests.id, requestId));
      }
      return Ok((await findReceipt(tx, id))!);
    });
  }

  async findIncidents(filters: IncidentFilters) {
    const rows = await this.conn
      .select({ id: incidents.id })
      .from(incidents)
      .innerJoin(receipts, eq(incidents.receiptId, receipts.id))
      .where(
        and(
          filters.receiptId ? eq(incidents.receiptId, filters.receiptId) : undefined,
          filters.status ? eq(incidents.status, filters.status) : undefined,
          filters.branchId ? eq(receipts.branchId, filters.branchId) : undefined,
        ),
      )
      .orderBy(asc(incidents.createdAt));
    const details = [];
    for (const row of rows) details.push(await findIncident(this.conn, row.id));
    return details.filter((incident) => incident !== undefined);
  }

  findIncident(id: string) {
    return findIncident(this.conn, id);
  }

  async createIncident(
    reportedBy: string,
    incident: NewIncident,
  ): Promise<Result<Incident, CreateIncidentError>> {
    const [receipt] = await this.conn
      .select({ status: receipts.status })
      .from(receipts)
      .where(eq(receipts.id, incident.receiptId));
    if (!receipt) return Err(new ReceiptNotFoundError());
    const inProgress = checkInProgress(receipt, "Incidents can only be reported while receiving");
    if (inProgress.isErr()) return inProgress;

    const [item] = await this.conn
      .select({ id: receiptItems.id })
      .from(receiptItems)
      .where(
        and(
          eq(receiptItems.id, incident.receiptItemId),
          eq(receiptItems.receiptId, incident.receiptId),
        ),
      );
    if (!item) return Err(new ReceiptItemNotFoundError("Receipt item not found for this receipt"));

    const [created] = await this.conn
      .insert(incidents)
      .values({ incidentNumber: generateShortCode(), ...incident, reportedBy })
      .returning({ id: incidents.id });
    return Ok((await findIncident(this.conn, created!.id))!);
  }

  updateIncident(
    id: string,
    actorId: string,
    changes: IncidentChanges,
    viewer: BranchViewer,
  ): Promise<Result<Incident, UpdateIncidentError>> {
    return inTransactionResult<Incident, UpdateIncidentError>(this.conn, async (tx) => {
      const [incident] = await tx
        .select()
        .from(incidents)
        .where(eq(incidents.id, id))
        .for("update");
      if (!incident) return Err(new IncidentNotFoundError());

      if (changes.assignedTo) {
        const [assignee] = await tx
          .select({ branchId: users.branchId, role: users.role })
          .from(users)
          .where(eq(users.id, changes.assignedTo));
        if (!assignee) return Err(new AssigneeNotFoundError());
        const assignable = checkAssignee(viewer, assignee);
        if (assignable.isErr()) return assignable;
      }

      const now = new Date();
      const next = changeIncident(incident, changes, actorId, now);
      if (next.isErr()) return next;
      await tx
        .update(incidents)
        .set({ ...next.unwrap(), updatedAt: now })
        .where(eq(incidents.id, id));
      return Ok((await findIncident(tx, id))!);
    });
  }
}

/** Locks a receipt and checks it is in progress. */
async function lockInProgress(
  tx: Executor,
  id: string,
): Promise<
  Result<{ inventoryDayId: string; shipmentId: string; branchId: string }, ChangeReceiptError>
> {
  const [receipt] = await tx
    .select({
      inventoryDayId: receipts.inventoryDayId,
      shipmentId: receipts.shipmentId,
      branchId: receipts.branchId,
      status: receipts.status,
    })
    .from(receipts)
    .where(eq(receipts.id, id))
    .for("update");
  if (!receipt) return Err(new ReceiptNotFoundError());
  const inProgress = checkInProgress(receipt);
  if (inProgress.isErr()) return inProgress;
  return Ok(receipt);
}

/**
 * The branch's inventory day for `businessDate`, opened by `actorId` when it does not exist yet;
 * undefined when it is closed.
 */
async function openDay(tx: Executor, branchId: string, businessDate: string, actorId: string) {
  const findDay = async () =>
    (
      await tx
        .select()
        .from(inventoryDays)
        .where(
          and(eq(inventoryDays.branchId, branchId), eq(inventoryDays.businessDate, businessDate)),
        )
        .for("update")
    )[0];

  let day = await findDay();
  if (!day) {
    const [created] = await tx
      .insert(inventoryDays)
      .values({ branchId, businessDate, openedBy: actorId })
      .onConflictDoNothing({ target: [inventoryDays.branchId, inventoryDays.businessDate] })
      .returning();
    day = created ?? (await findDay());
  }
  return day && day.status !== "closed" ? day : undefined;
}

async function findReceipt(conn: Executor, id: string): Promise<ReceiptDetail | undefined> {
  const [receipt] = await conn
    .select({
      id: receipts.id,
      receiptNumber: receipts.receiptNumber,
      shipmentId: receipts.shipmentId,
      inventoryDayId: receipts.inventoryDayId,
      businessDate: inventoryDays.businessDate,
      branch: { id: branches.id, name: branches.name },
      status: receipts.status,
      receivedBy: { id: receivers.id, userName: receivers.userName },
      startedAt: receipts.startedAt,
      completedAt: receipts.completedAt,
      notes: receipts.notes,
      createdAt: receipts.createdAt,
      updatedAt: receipts.updatedAt,
    })
    .from(receipts)
    .innerJoin(inventoryDays, eq(receipts.inventoryDayId, inventoryDays.id))
    .innerJoin(branches, eq(receipts.branchId, branches.id))
    .leftJoin(receivers, eq(receipts.receivedBy, receivers.id))
    .where(eq(receipts.id, id));
  if (!receipt) return undefined;

  const items = await conn
    .select({
      id: receiptItems.id,
      shipmentItemId: receiptItems.shipmentItemId,
      replenishmentRequestItemId: shipmentItems.replenishmentRequestItemId,
      supply: { id: supplies.id, sku: supplies.sku, name: supplies.name },
      usagePurposeId: replenishmentRequestItems.usagePurposeId,
      usagePurposeName: usagePurposes.name,
      expectedQuantity: receiptItems.expectedQuantity,
      receivedQuantity: receiptItems.receivedQuantity,
      entryUnitId: receiptItems.entryUnitId,
      entryUnitBaseQuantity: receiptItems.entryUnitBaseQuantity,
      requestedEntryUnitId: replenishmentRequestItems.entryUnitId,
      requestedEntryUnitBaseQuantity: replenishmentRequestItems.entryUnitBaseQuantity,
      unitPriceAtReceipt: receiptItems.unitPriceAtReceipt,
      receivedAmount: receiptItems.receivedAmount,
      condition: receiptItems.condition,
      checkedAt: receiptItems.checkedAt,
      createdAt: receiptItems.createdAt,
    })
    .from(receiptItems)
    .innerJoin(shipmentItems, eq(receiptItems.shipmentItemId, shipmentItems.id))
    .innerJoin(
      replenishmentRequestItems,
      eq(shipmentItems.replenishmentRequestItemId, replenishmentRequestItems.id),
    )
    .innerJoin(supplies, eq(receiptItems.supplyId, supplies.id))
    .innerJoin(usagePurposes, eq(replenishmentRequestItems.usagePurposeId, usagePurposes.id))
    .where(eq(receiptItems.receiptId, id))
    .orderBy(asc(supplies.name), asc(receiptItems.createdAt));
  return { ...receipt, items };
}

async function findIncident(conn: Executor, id: string): Promise<Incident | undefined> {
  const [incident] = await conn
    .select({
      id: incidents.id,
      incidentNumber: incidents.incidentNumber,
      receiptId: incidents.receiptId,
      receiptItemId: incidents.receiptItemId,
      type: incidents.type,
      status: incidents.status,
      description: incidents.description,
      reportedBy: { id: users.id, userName: users.userName },
      assignedTo: { id: assignees.id, userName: assignees.userName },
      resolution: incidents.resolution,
      resolvedBy: { id: resolvers.id, userName: resolvers.userName },
      resolvedAt: incidents.resolvedAt,
      createdAt: incidents.createdAt,
      updatedAt: incidents.updatedAt,
    })
    .from(incidents)
    .innerJoin(users, eq(incidents.reportedBy, users.id))
    .leftJoin(assignees, eq(incidents.assignedTo, assignees.id))
    .leftJoin(resolvers, eq(incidents.resolvedBy, resolvers.id))
    .where(eq(incidents.id, id));
  return incident;
}
