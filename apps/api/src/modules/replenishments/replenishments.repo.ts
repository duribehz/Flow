import { and, asc, eq } from "drizzle-orm";

import { AppError } from "@/shared/errors/app-error.js";
import type { Executor } from "@/shared/infrastructure/database/client.js";
import { calculateLineTotal } from "@/shared/domain/quantities.js";
import { generateShortCode } from "@/shared/domain/short-code.js";
import { quantityInBase, resolveEntryUnit } from "../supplies/supply-units.js";
import { branches } from "../branches/branches.schema.js";
import {
  inventoryCountItems,
  inventoryCounts,
  inventoryDays,
} from "../inventory/inventory.schema.js";
import { suppliers } from "../suppliers/suppliers.schema.js";
import { categories, supplies, supplySuppliers, units } from "../supplies/supplies.schema.js";
import { usagePurposes } from "../usage-purposes/usage-purposes.schema.js";
import { users } from "../users/users.schema.js";
import { replenishmentRequestItems, replenishmentRequests } from "./replenishments.schema.js";

export type AddReplenishmentRequestItemInput = {
  supplyId: string;
  usagePurposeId: string;
  requestedQuantity: number;
  unitId?: string | null;
  supplierId?: string;
};

export class ReplenishmentsRepo {
  constructor(private readonly conn: Executor) {}

  async createDraftFromSubmittedCount(countId: string, requestedBy: string) {
    const [count] = await this.conn
      .select({
        id: inventoryCounts.id,
        branchId: inventoryCounts.branchId,
        inventoryDayId: inventoryCounts.inventoryDayId,
        status: inventoryCounts.status,
        businessDate: inventoryDays.businessDate,
      })
      .from(inventoryCounts)
      .innerJoin(inventoryDays, eq(inventoryCounts.inventoryDayId, inventoryDays.id))
      .where(eq(inventoryCounts.id, countId));

    if (!count) throw new AppError(404, "INVENTORY_COUNT_NOT_FOUND", "Inventory count not found");
    if (count.status !== "submitted") {
      throw new AppError(
        409,
        "INVENTORY_COUNT_NOT_SUBMITTED",
        "Only submitted counts can create a replenishment request",
      );
    }

    const existing = await this.getReplenishmentByCountId(countId);
    if (existing) {
      throw new AppError(
        409,
        "REPLENISHMENT_ALREADY_EXISTS",
        "A replenishment request already exists for this count",
      );
    }

    const requestNumber = generateShortCode();
    const [request] = await this.conn
      .insert(replenishmentRequests)
      .values({
        requestNumber,
        branchId: count.branchId,
        inventoryCountId: countId,
        requestedBy,
      })
      .returning();

    return request!;
  }

  async getSubmittedReplenishments() {
    const replenishments = await this.conn
      .select({
        id: replenishmentRequests.id,
        requestNumber: replenishmentRequests.requestNumber,
        branch: {
          id: branches.id,
          name: branches.name,
        },
        requestedBy: {
          id: users.id,
          userName: users.userName,
        },
        submittedAt: replenishmentRequests.submittedAt,
        createdAt: replenishmentRequests.createdAt,
      })
      .from(replenishmentRequests)
      .innerJoin(branches, eq(replenishmentRequests.branchId, branches.id))
      .innerJoin(users, eq(replenishmentRequests.requestedBy, users.id))
      .where(eq(replenishmentRequests.status, "submitted"))
      .orderBy(asc(replenishmentRequests.submittedAt), asc(replenishmentRequests.createdAt));

    return replenishments.map((replenishment) => ({
      ...replenishment,
      status: "submitted" as const,
    }));
  }

  async getDraftReplenishments() {
    const replenishments = await this.conn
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

    return replenishments.map((replenishment) => ({
      ...replenishment,
      status: "draft" as const,
    }));
  }

  async getReplenishmentById(replenishmentId: string, conn: Executor = this.conn) {
    const [replenishment] = await conn
      .select({
        id: replenishmentRequests.id,
        requestNumber: replenishmentRequests.requestNumber,
        inventoryCountId: replenishmentRequests.inventoryCountId,
        status: replenishmentRequests.status,
        branch: {
          id: branches.id,
          name: branches.name,
        },
        requestedBy: {
          id: users.id,
          userName: users.userName,
        },
        submittedAt: replenishmentRequests.submittedAt,
        notes: replenishmentRequests.notes,
        createdAt: replenishmentRequests.createdAt,
        updatedAt: replenishmentRequests.updatedAt,
      })
      .from(replenishmentRequests)
      .innerJoin(branches, eq(replenishmentRequests.branchId, branches.id))
      .innerJoin(users, eq(replenishmentRequests.requestedBy, users.id))
      .where(eq(replenishmentRequests.id, replenishmentId));

    if (!replenishment) return undefined;

    const items = await conn
      .select({
        id: replenishmentRequestItems.id,
        supply: {
          id: supplies.id,
          sku: supplies.sku,
          name: supplies.name,
        },
        category: {
          id: categories.id,
          name: categories.name,
        },
        unit: {
          id: units.id,
          name: units.name,
          symbol: units.symbol,
        },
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
          eq(inventoryCountItems.inventoryCountId, replenishment.inventoryCountId),
          eq(inventoryCountItems.supplyId, replenishmentRequestItems.supplyId),
        ),
      )
      .where(eq(replenishmentRequestItems.replenishmentRequestId, replenishmentId))
      .orderBy(asc(supplies.name), asc(replenishmentRequestItems.createdAt));

    return {
      ...replenishment,
      items: items.map(({ supplierId, supplierName, ...item }) => ({
        ...item,
        supplier: supplierId && supplierName ? { id: supplierId, name: supplierName } : null,
      })),
    };
  }

  async updateNotes(replenishmentId: string, notes: string | null) {
    return this.runInTransaction(async (conn) => {
      await this.assertDraft(replenishmentId, conn);
      const [updated] = await conn
        .update(replenishmentRequests)
        .set({ notes, updatedAt: new Date() })
        .where(eq(replenishmentRequests.id, replenishmentId))
        .returning({ id: replenishmentRequests.id });
      if (!updated) throw draftConflict();
      return (await this.getReplenishmentById(replenishmentId, conn))!;
    });
  }

  async addItem(replenishmentId: string, input: AddReplenishmentRequestItemInput) {
    return this.runInTransaction(async (conn) => {
      await this.assertDraft(replenishmentId, conn);
      const [supply] = await conn
        .select({ id: supplies.id, unitCost: supplies.unitCost })
        .from(supplies)
        .where(and(eq(supplies.id, input.supplyId), eq(supplies.active, true)));
      if (!supply) throw new AppError(404, "SUPPLY_NOT_FOUND", "Active supply not found");

      const [purpose] = await conn
        .select({ id: usagePurposes.id })
        .from(usagePurposes)
        .where(and(eq(usagePurposes.id, input.usagePurposeId), eq(usagePurposes.active, true)));
      if (!purpose) {
        throw new AppError(404, "USAGE_PURPOSE_NOT_FOUND", "Active usage purpose not found");
      }

      const supplierId = await resolveSupplier(conn, supply.id, input.supplierId);
      const entry = await resolveEntryUnit(conn, supply.id, input.unitId);
      const requestedQuantity = quantityInBase(input.requestedQuantity, entry);
      await conn.insert(replenishmentRequestItems).values({
        replenishmentRequestId: replenishmentId,
        supplyId: supply.id,
        usagePurposeId: purpose.id,
        supplierId,
        suggestedQuantity: null,
        requestedQuantity,
        ...entry,
        fulfilledQuantity: 0,
        unitCost: supply.unitCost,
        lineTotal: calculateLineTotalOrAppError(requestedQuantity, supply.unitCost),
      });
      await this.touchRequest(replenishmentId, conn);
      return (await this.getReplenishmentById(replenishmentId, conn))!;
    });
  }

  async updateItem(
    replenishmentId: string,
    itemId: string,
    enteredQuantity: number | undefined,
    usagePurposeId?: string,
    unitId?: string | null,
    supplierId?: string,
  ) {
    return this.runInTransaction(async (conn) => {
      await this.assertDraft(replenishmentId, conn);
      const [item] = await conn
        .select()
        .from(replenishmentRequestItems)
        .where(
          and(
            eq(replenishmentRequestItems.id, itemId),
            eq(replenishmentRequestItems.replenishmentRequestId, replenishmentId),
          ),
        );
      if (!item) throw new AppError(404, "REPLENISHMENT_ITEM_NOT_FOUND", "Request item not found");

      if (usagePurposeId !== undefined) {
        const [purpose] = await conn
          .select({ id: usagePurposes.id })
          .from(usagePurposes)
          .where(and(eq(usagePurposes.id, usagePurposeId), eq(usagePurposes.active, true)));
        if (!purpose) {
          throw new AppError(404, "USAGE_PURPOSE_NOT_FOUND", "Active usage purpose not found");
        }
      }

      // A new quantity comes in the unit given with it (the base unit when none is given).
      const entry =
        enteredQuantity === undefined
          ? undefined
          : await resolveEntryUnit(conn, item.supplyId, unitId);
      const requestedQuantity =
        enteredQuantity === undefined || !entry
          ? item.requestedQuantity
          : quantityInBase(enteredQuantity, entry);

      await conn
        .update(replenishmentRequestItems)
        .set({
          requestedQuantity,
          ...entry,
          usagePurposeId: usagePurposeId ?? item.usagePurposeId,
          supplierId:
            supplierId === undefined
              ? item.supplierId
              : await resolveSupplier(conn, item.supplyId, supplierId),
          lineTotal: calculateLineTotalOrAppError(requestedQuantity, item.unitCost),
        })
        .where(eq(replenishmentRequestItems.id, itemId));
      await this.touchRequest(replenishmentId, conn);
      return (await this.getReplenishmentById(replenishmentId, conn))!;
    });
  }

  async deleteItem(replenishmentId: string, itemId: string) {
    return this.runInTransaction(async (conn) => {
      await this.assertDraft(replenishmentId, conn);
      const [deleted] = await conn
        .delete(replenishmentRequestItems)
        .where(
          and(
            eq(replenishmentRequestItems.id, itemId),
            eq(replenishmentRequestItems.replenishmentRequestId, replenishmentId),
          ),
        )
        .returning({ id: replenishmentRequestItems.id });
      if (!deleted)
        throw new AppError(404, "REPLENISHMENT_ITEM_NOT_FOUND", "Request item not found");
      await this.touchRequest(replenishmentId, conn);
      return (await this.getReplenishmentById(replenishmentId, conn))!;
    });
  }

  async submit(replenishmentId: string) {
    return this.runInTransaction(async (conn) => {
      await this.assertDraft(replenishmentId, conn);
      const items = await conn
        .select({ requestedQuantity: replenishmentRequestItems.requestedQuantity })
        .from(replenishmentRequestItems)
        .where(eq(replenishmentRequestItems.replenishmentRequestId, replenishmentId));
      if (items.length === 0 || items.some((item) => item.requestedQuantity <= 0)) {
        throw new AppError(
          400,
          "REPLENISHMENT_ITEMS_REQUIRE_POSITIVE_QUANTITY",
          "A replenishment request requires items with positive requested quantities",
        );
      }

      const submittedAt = new Date();
      const [updated] = await conn
        .update(replenishmentRequests)
        .set({
          status: "submitted",
          submittedAt,
          updatedAt: submittedAt,
        })
        .where(
          and(
            eq(replenishmentRequests.id, replenishmentId),
            eq(replenishmentRequests.status, "draft"),
          ),
        )
        .returning({ id: replenishmentRequests.id });
      if (!updated) throw draftConflict();
      return (await this.getReplenishmentById(replenishmentId, conn))!;
    });
  }

  async getReplenishmentByCountId(inventoryCountId: string) {
    const [row] = await this.conn
      .select()
      .from(replenishmentRequests)
      .where(eq(replenishmentRequests.inventoryCountId, inventoryCountId));
    return row;
  }

  /** Corrects a line's subtotal once the order was sent or received. */
  async adjustItemTotal(replenishmentId: string, itemId: string, lineTotal: number) {
    return this.runInTransaction(async (conn) => {
      const [request] = await conn
        .select({ status: replenishmentRequests.status })
        .from(replenishmentRequests)
        .where(eq(replenishmentRequests.id, replenishmentId))
        .for("update");
      if (!request) throw new AppError(404, "REPLENISHMENT_NOT_FOUND", "Replenishment not found");
      if (request.status !== "submitted" && request.status !== "fulfilled") {
        throw new AppError(
          409,
          "REPLENISHMENT_NOT_CLOSED",
          "Subtotals can only be adjusted once the order was sent or received",
        );
      }

      const [updated] = await conn
        .update(replenishmentRequestItems)
        .set({ lineTotal, lineTotalAdjustedAt: new Date() })
        .where(
          and(
            eq(replenishmentRequestItems.id, itemId),
            eq(replenishmentRequestItems.replenishmentRequestId, replenishmentId),
          ),
        )
        .returning({ id: replenishmentRequestItems.id });
      if (!updated) {
        throw new AppError(404, "REPLENISHMENT_ITEM_NOT_FOUND", "Request item not found");
      }
      await this.touchRequest(replenishmentId, conn);
      return (await this.getReplenishmentById(replenishmentId, conn))!;
    });
  }

  private async assertDraft(replenishmentId: string, conn: Executor) {
    const [request] = await conn
      .select({ status: replenishmentRequests.status })
      .from(replenishmentRequests)
      .where(eq(replenishmentRequests.id, replenishmentId))
      .for("update");
    if (!request) throw new AppError(404, "REPLENISHMENT_NOT_FOUND", "Replenishment not found");
    if (request.status !== "draft") throw draftConflict();
  }

  private touchRequest(replenishmentId: string, conn: Executor) {
    return conn
      .update(replenishmentRequests)
      .set({ updatedAt: new Date() })
      .where(eq(replenishmentRequests.id, replenishmentId));
  }

  private runInTransaction<T>(callback: (conn: Executor) => Promise<T>) {
    if ("transaction" in this.conn) return this.conn.transaction(callback);
    return callback(this.conn);
  }
}

function calculateLineTotalOrAppError(storedQuantity: number, unitCostCents: number) {
  try {
    return calculateLineTotal(storedQuantity, unitCostCents);
  } catch (error) {
    if (error instanceof RangeError) {
      throw new AppError(400, "INVALID_REPLENISHMENT_AMOUNT", error.message);
    }
    throw error;
  }
}

function draftConflict() {
  return new AppError(409, "REPLENISHMENT_NOT_DRAFT", "Replenishment is not a draft");
}

export type SubmittedReplenishment = Awaited<
  ReturnType<ReplenishmentsRepo["getSubmittedReplenishments"]>
>[number];
export type ReplenishmentDetail = NonNullable<
  Awaited<ReturnType<ReplenishmentsRepo["getReplenishmentById"]>>
>;

/**
 * The supplier a line is ordered from. A given supplier must be one of the article's; without
 * one, the article's first supplier by name is used (null if it has none).
 */
async function resolveSupplier(conn: Executor, supplyId: string, supplierId: string | undefined) {
  if (supplierId) {
    const [link] = await conn
      .select({ id: supplySuppliers.supplierId })
      .from(supplySuppliers)
      .where(
        and(eq(supplySuppliers.supplyId, supplyId), eq(supplySuppliers.supplierId, supplierId)),
      );
    if (!link) {
      throw new AppError(400, "SUPPLIER_NOT_AVAILABLE", "The article is not sold by that supplier");
    }
    return supplierId;
  }

  const [first] = await conn
    .select({ id: suppliers.id })
    .from(supplySuppliers)
    .innerJoin(suppliers, eq(supplySuppliers.supplierId, suppliers.id))
    .where(eq(supplySuppliers.supplyId, supplyId))
    .orderBy(asc(suppliers.name))
    .limit(1);
  return first?.id ?? null;
}
