import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransactionResult } from "@/infrastructure/database/transaction.js";
import { generateShortCode } from "@/shared/short-code.js";
import { branchSupplySettings } from "../../branch-supply-settings/schema/branch-supply-settings.js";
import { branches } from "../../branches/schema/branches.js";
import { categories } from "../../categories/schema/categories.js";
import { receiptItems, receipts } from "../../receipts/schema/receipts.js";
import { replenishmentRequests } from "../../replenishments/schema/replenishments.js";
import { BASE_ENTRY_UNIT, quantityInBase } from "../../supplies/entities/entry-unit.js";
import { assertSafeStoredQuantity } from "../../supplies/entities/quantities.js";
import { entryUnitOf } from "../../supplies/repositories/supply-repo.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { branchTransferItems, branchTransfers } from "../../transfers/schema/transfers.js";
import { units } from "../../units/schema/units.js";
import {
  checkCountDraft,
  CountBranchNotFoundError,
  CountSupplyNotAvailableError,
  InventoryCountAlreadyExistsError,
  InventoryCountNotFoundError,
  InventoryCountNotSubmittedError,
  latestCountBySupply,
  ReceiptInProgressError,
  ReplenishmentAlreadyExistsError,
  requestedChanges,
  type InventoryCountDetail,
} from "../entities/inventory-count.js";
import {
  checkDayOpen,
  InventoryDayNotFoundError,
  type InventoryDay,
} from "../entities/inventory-day.js";
import type {
  CreateCountError,
  InventoryCountChanges,
  InventoryCountFilters,
  InventoryDayFilters,
  InventoryRepo,
  NewInventoryCount,
  NewInventoryDay,
  OpenDayError,
  ReviewCountError,
  SubmitCountError,
  UpdateCountError,
} from "../interfaces/inventory-repo.js";
import {
  inventoryCountItems,
  inventoryCountRequestedSupplies,
  inventoryCounts,
  inventoryDays,
  inventoryMovements,
} from "../schema/inventory.js";

export class DrizzleInventoryRepo implements InventoryRepo {
  constructor(private readonly conn: Executor) {}

  findSupplies() {
    return this.conn
      .select({
        id: supplies.id,
        sku: supplies.sku,
        name: supplies.name,
        active: supplies.active,
        category: { name: categories.name },
        unit: { symbol: units.symbol },
      })
      .from(supplies)
      .innerJoin(categories, eq(supplies.categoryId, categories.id))
      .innerJoin(units, eq(supplies.unitId, units.id))
      .orderBy(asc(supplies.name), asc(supplies.sku));
  }

  async findLastReports(branchId: string) {
    const reports = await this.conn
      .selectDistinctOn([inventoryCountItems.supplyId], {
        supplyId: inventoryCountItems.supplyId,
        closingQuantity: inventoryCountItems.closingQuantity,
        businessDate: inventoryDays.businessDate,
        reportedAt: inventoryCountItems.reportedAt,
      })
      .from(inventoryCountItems)
      .innerJoin(inventoryCounts, eq(inventoryCountItems.inventoryCountId, inventoryCounts.id))
      .innerJoin(inventoryDays, eq(inventoryCounts.inventoryDayId, inventoryDays.id))
      .where(and(eq(inventoryCounts.branchId, branchId), eq(inventoryCountItems.counted, true)))
      .orderBy(
        inventoryCountItems.supplyId,
        desc(inventoryDays.businessDate),
        desc(inventoryCountItems.reportedAt),
      );

    const movements = await this.conn
      .select({
        supplyId: inventoryMovements.supplyId,
        quantity: inventoryMovements.quantity,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .where(eq(inventoryMovements.branchId, branchId));

    return reports.map((report) => {
      const since = report.reportedAt ?? new Date(`${report.businessDate}T00:00:00.000Z`);
      const movementsSince = movements
        .filter((movement) => movement.supplyId === report.supplyId && movement.createdAt > since)
        .reduce((total, movement) => total + movement.quantity, 0);
      return {
        supplyId: report.supplyId,
        closingQuantity: report.closingQuantity,
        businessDate: report.businessDate,
        reportedAt: report.reportedAt?.toISOString() ?? null,
        movementsSince,
        currentQuantity:
          report.closingQuantity === null ? null : report.closingQuantity + movementsSince,
      };
    });
  }

  openDay(
    actorId: string,
    day: NewInventoryDay,
  ): Promise<Result<{ day: InventoryDay; created: boolean }, OpenDayError>> {
    return inTransactionResult<{ day: InventoryDay; created: boolean }, OpenDayError>(
      this.conn,
      async (tx) => {
        const [branch] = await tx
          .select({ id: branches.id })
          .from(branches)
          .where(eq(branches.id, day.branchId));
        if (!branch) return Err(new CountBranchNotFoundError());

        const [created] = await tx
          .insert(inventoryDays)
          .values({
            branchId: day.branchId,
            businessDate: day.businessDate,
            openedBy: actorId,
            notes: day.notes ?? null,
          })
          .onConflictDoNothing({ target: [inventoryDays.branchId, inventoryDays.businessDate] })
          .returning();
        const current =
          created ??
          (
            await tx
              .select()
              .from(inventoryDays)
              .where(
                and(
                  eq(inventoryDays.branchId, day.branchId),
                  eq(inventoryDays.businessDate, day.businessDate),
                ),
              )
              .for("update")
          )[0];
        if (!current) throw new Error("The inventory day was neither created nor found");
        const open = checkDayOpen(current);
        if (open.isErr()) return open;
        return Ok({ day: current, created: created !== undefined });
      },
    );
  }

  findDays(filters: InventoryDayFilters) {
    return this.conn
      .select()
      .from(inventoryDays)
      .where(
        and(
          filters.branchId ? eq(inventoryDays.branchId, filters.branchId) : undefined,
          filters.businessDate ? eq(inventoryDays.businessDate, filters.businessDate) : undefined,
          filters.status ? eq(inventoryDays.status, filters.status) : undefined,
        ),
      )
      .orderBy(desc(inventoryDays.businessDate), desc(inventoryDays.createdAt));
  }

  async findDay(id: string) {
    const [day] = await this.conn.select().from(inventoryDays).where(eq(inventoryDays.id, id));
    return day;
  }

  createCount(
    actorId: string,
    count: NewInventoryCount,
  ): Promise<Result<InventoryCountDetail, CreateCountError>> {
    return inTransactionResult<InventoryCountDetail, CreateCountError>(this.conn, async (tx) => {
      const [day] = await tx
        .select()
        .from(inventoryDays)
        .where(eq(inventoryDays.id, count.inventoryDayId))
        .for("update");
      if (!day) return Err(new InventoryDayNotFoundError());
      const open = checkDayOpen(day);
      if (open.isErr()) return open;

      const [created] = await tx
        .insert(inventoryCounts)
        .values({
          inventoryDayId: day.id,
          branchId: day.branchId,
          notes: count.notes ?? null,
          createdBy: actorId,
        })
        .onConflictDoNothing({ target: inventoryCounts.inventoryDayId })
        .returning();
      if (!created) return Err(new InventoryCountAlreadyExistsError());

      // The branch's tracked articles, and whatever was transferred in today.
      const tracked = await tx
        .select({ supplyId: supplies.id })
        .from(branchSupplySettings)
        .innerJoin(supplies, eq(branchSupplySettings.supplyId, supplies.id))
        .where(
          and(
            eq(branchSupplySettings.branchId, day.branchId),
            eq(branchSupplySettings.active, true),
            eq(supplies.active, true),
          ),
        );
      const transferred = await tx
        .select({ supplyId: branchTransferItems.supplyId })
        .from(branchTransferItems)
        .innerJoin(branchTransfers, eq(branchTransferItems.transferId, branchTransfers.id))
        .where(
          and(
            eq(branchTransfers.acceptedInventoryDayId, day.id),
            eq(branchTransfers.status, "accepted"),
          ),
        );
      const candidates = [...new Set([...tracked, ...transferred].map((row) => row.supplyId))];
      if (candidates.length === 0) return Ok({ ...created, items: [], requestedSupplyIds: [] });

      const ordered = await tx
        .select({ id: supplies.id })
        .from(supplies)
        .where(inArray(supplies.id, candidates))
        .orderBy(asc(supplies.name), asc(supplies.sku));
      const items = await tx
        .insert(inventoryCountItems)
        .values(
          await newCountItems(
            tx,
            created.id,
            day,
            ordered.map((supply) => supply.id),
          ),
        )
        .returning();
      return Ok({ ...created, items, requestedSupplyIds: [] });
    });
  }

  findCounts(filters: InventoryCountFilters) {
    return this.conn
      .select()
      .from(inventoryCounts)
      .where(
        and(
          filters.inventoryDayId
            ? eq(inventoryCounts.inventoryDayId, filters.inventoryDayId)
            : undefined,
          filters.branchId ? eq(inventoryCounts.branchId, filters.branchId) : undefined,
          filters.status ? eq(inventoryCounts.status, filters.status) : undefined,
        ),
      )
      .orderBy(desc(inventoryCounts.createdAt));
  }

  findCount(id: string) {
    return findCount(this.conn, id);
  }

  updateCount(
    id: string,
    changes: InventoryCountChanges,
  ): Promise<Result<InventoryCountDetail, UpdateCountError>> {
    return inTransactionResult<InventoryCountDetail, UpdateCountError>(this.conn, async (tx) => {
      const [locked] = await tx
        .select({ id: inventoryCounts.id })
        .from(inventoryCounts)
        .where(eq(inventoryCounts.id, id))
        .for("update");
      if (!locked) return Err(new InventoryCountNotFoundError());
      const current = (await findCount(tx, id))!;
      const draft = checkCountDraft(current);
      if (draft.isErr()) return draft;

      // Articles counted that the count did not list yet join it.
      const listed = new Set(current.items.map((item) => item.supplyId));
      const joining = [...new Set((changes.items ?? []).map((item) => item.supplyId))].filter(
        (supplyId) => !listed.has(supplyId),
      );
      if (joining.length > 0) {
        if (!(await allActive(tx, joining))) return Err(new CountSupplyNotAvailableError());
        const [day] = await tx
          .select()
          .from(inventoryDays)
          .where(eq(inventoryDays.id, current.inventoryDayId));
        if (!day) return Err(new InventoryDayNotFoundError());
        await tx.insert(inventoryCountItems).values(await newCountItems(tx, id, day, joining));
      }

      if (changes.notes !== undefined) {
        await tx
          .update(inventoryCounts)
          .set({ notes: changes.notes })
          .where(eq(inventoryCounts.id, id));
      }

      for (const item of changes.items ?? []) {
        let counted: {
          closingQuantity: number | null;
          entryUnitId: string | null;
          entryUnitBaseQuantity: number | null;
        } = {
          closingQuantity: null,
          ...BASE_ENTRY_UNIT,
        };
        if (item.closingQuantity !== null) {
          const entry = await entryUnitOf(tx, item.supplyId, item.unitId);
          if (entry.isErr()) return entry;
          counted = {
            closingQuantity: quantityInBase(item.closingQuantity, entry.unwrap()),
            ...entry.unwrap(),
          };
        }
        await tx
          .update(inventoryCountItems)
          .set({
            ...counted,
            counted: item.closingQuantity !== null,
            reportedAt: item.closingQuantity !== null ? new Date() : null,
          })
          .where(
            and(
              eq(inventoryCountItems.inventoryCountId, id),
              eq(inventoryCountItems.supplyId, item.supplyId),
            ),
          );
      }

      if (changes.requestedSupplyIds) {
        const { added, removed } = requestedChanges(
          current.requestedSupplyIds,
          changes.requestedSupplyIds,
        );
        if (added.length > 0 && !(await allActive(tx, added))) {
          return Err(new CountSupplyNotAvailableError());
        }
        if (removed.length > 0) {
          await tx
            .delete(inventoryCountRequestedSupplies)
            .where(
              and(
                eq(inventoryCountRequestedSupplies.inventoryCountId, id),
                inArray(inventoryCountRequestedSupplies.supplyId, removed),
              ),
            );
        }
        // One row at a time so created_at keeps the order they were picked in.
        for (const supplyId of added) {
          await tx
            .insert(inventoryCountRequestedSupplies)
            .values({ inventoryCountId: id, supplyId })
            .onConflictDoNothing();
        }
      }

      return Ok((await findCount(tx, id))!);
    });
  }

  submitCount(
    id: string,
    actorId: string,
  ): Promise<Result<InventoryCountDetail, SubmitCountError>> {
    return inTransactionResult<InventoryCountDetail, SubmitCountError>(this.conn, async (tx) => {
      const [current] = await tx
        .select()
        .from(inventoryCounts)
        .where(eq(inventoryCounts.id, id))
        .for("update");
      if (!current) return Err(new InventoryCountNotFoundError());
      const draft = checkCountDraft(current);
      if (draft.isErr()) return draft;

      const [day] = await tx
        .select({
          id: inventoryDays.id,
          status: inventoryDays.status,
          branchId: inventoryDays.branchId,
          businessDate: inventoryDays.businessDate,
        })
        .from(inventoryDays)
        .where(eq(inventoryDays.id, current.inventoryDayId))
        .for("update");
      const open = checkDayOpen(day);
      if (open.isErr()) return open;
      const [receiving] = await tx
        .select({ id: receipts.id })
        .from(receipts)
        .where(
          and(
            eq(receipts.branchId, day!.branchId),
            eq(receipts.businessDate, day!.businessDate),
            inArray(receipts.status, ["pending", "in_progress"]),
          ),
        );
      if (receiving) return Err(new ReceiptInProgressError());

      // What came in during the day is settled now that no receipt is open.
      const received = await receivedByDay(tx, day!);
      const items = await tx
        .select({ id: inventoryCountItems.id, supplyId: inventoryCountItems.supplyId })
        .from(inventoryCountItems)
        .where(eq(inventoryCountItems.inventoryCountId, id));
      for (const item of items) {
        await tx
          .update(inventoryCountItems)
          .set({ receivedQuantity: received.get(item.supplyId) ?? null })
          .where(eq(inventoryCountItems.id, item.id));
      }

      const submittedAt = new Date();
      await tx
        .update(inventoryCounts)
        .set({ status: "submitted", submittedBy: actorId, submittedAt })
        .where(eq(inventoryCounts.id, id));
      await tx
        .update(inventoryDays)
        .set({ status: "closed", closedBy: actorId, closedAt: submittedAt })
        .where(eq(inventoryDays.id, current.inventoryDayId));

      // The count starts the branch's draft order for the day.
      const [order] = await tx
        .insert(replenishmentRequests)
        .values({
          requestNumber: generateShortCode(),
          branchId: current.branchId,
          inventoryCountId: id,
          requestedBy: actorId,
        })
        .onConflictDoNothing({ target: replenishmentRequests.inventoryCountId })
        .returning({ id: replenishmentRequests.id });
      if (!order) return Err(new ReplenishmentAlreadyExistsError());

      return Ok((await findCount(tx, id))!);
    });
  }

  reviewCount(
    id: string,
    actorId: string,
  ): Promise<Result<InventoryCountDetail, ReviewCountError>> {
    return inTransactionResult<InventoryCountDetail, ReviewCountError>(this.conn, async (tx) => {
      const [reviewed] = await tx
        .update(inventoryCounts)
        .set({ status: "reviewed", reviewedBy: actorId, reviewedAt: new Date() })
        .where(and(eq(inventoryCounts.id, id), eq(inventoryCounts.status, "submitted")))
        .returning({ id: inventoryCounts.id });
      if (!reviewed) {
        const [existing] = await tx
          .select({ id: inventoryCounts.id })
          .from(inventoryCounts)
          .where(eq(inventoryCounts.id, id));
        return Err(
          existing ? new InventoryCountNotSubmittedError() : new InventoryCountNotFoundError(),
        );
      }
      return Ok((await findCount(tx, id))!);
    });
  }
}

async function findCount(conn: Executor, id: string): Promise<InventoryCountDetail | undefined> {
  const [count] = await conn.select().from(inventoryCounts).where(eq(inventoryCounts.id, id));
  if (!count) return undefined;

  const items = await conn
    .select()
    .from(inventoryCountItems)
    .where(eq(inventoryCountItems.inventoryCountId, id));
  const requested = await conn
    .select({ supplyId: inventoryCountRequestedSupplies.supplyId })
    .from(inventoryCountRequestedSupplies)
    .where(eq(inventoryCountRequestedSupplies.inventoryCountId, id))
    .orderBy(
      asc(inventoryCountRequestedSupplies.createdAt),
      asc(inventoryCountRequestedSupplies.id),
    );
  return { ...count, items, requestedSupplyIds: requested.map((row) => row.supplyId) };
}

async function allActive(tx: Executor, supplyIds: string[]) {
  const active = await tx
    .select({ id: supplies.id })
    .from(supplies)
    .where(and(inArray(supplies.id, supplyIds), eq(supplies.active, true)));
  return active.length === supplyIds.length;
}

/** Count lines for `supplyIds`, opened at the latest earlier count and with today's receipts. */
async function newCountItems(
  tx: Executor,
  countId: string,
  day: { id: string; branchId: string; businessDate: string },
  supplyIds: string[],
) {
  const previous = await latestEarlierCounts(tx, day.branchId, day.businessDate, supplyIds);
  const received = await receivedByDay(tx, day);
  return supplyIds.map((supplyId) => ({
    inventoryCountId: countId,
    supplyId,
    openingQuantity: previous.get(supplyId)?.closingQuantity ?? null,
    receivedQuantity: received.get(supplyId) ?? null,
    lastCountedAt: previous.get(supplyId)?.countedAt ?? null,
  }));
}

async function latestEarlierCounts(
  tx: Executor,
  branchId: string,
  businessDate: string,
  supplyIds: string[],
) {
  const rows = await tx
    .select({
      supplyId: inventoryCountItems.supplyId,
      closingQuantity: inventoryCountItems.closingQuantity,
      countedAt: inventoryCounts.submittedAt,
    })
    .from(inventoryCountItems)
    .innerJoin(inventoryCounts, eq(inventoryCountItems.inventoryCountId, inventoryCounts.id))
    .innerJoin(inventoryDays, eq(inventoryCounts.inventoryDayId, inventoryDays.id))
    .where(
      and(
        eq(inventoryCounts.branchId, branchId),
        inArray(inventoryCounts.status, ["submitted", "reviewed"]),
        eq(inventoryCountItems.counted, true),
        inArray(inventoryCountItems.supplyId, supplyIds),
        lt(inventoryDays.businessDate, businessDate),
      ),
    )
    .orderBy(desc(inventoryDays.businessDate), desc(inventoryCounts.submittedAt));
  return latestCountBySupply(rows);
}

/** What completed receipts and accepted transfers brought in on the day, per article. */
async function receivedByDay(
  tx: Executor,
  day: { id: string; branchId: string; businessDate: string },
) {
  const fromReceipts = await tx
    .select({
      supplyId: receiptItems.supplyId,
      total: sql<number>`coalesce(sum(${receiptItems.receivedQuantity}), 0)`,
    })
    .from(receiptItems)
    .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
    .where(
      and(
        eq(receipts.branchId, day.branchId),
        eq(receipts.businessDate, day.businessDate),
        eq(receipts.status, "completed"),
      ),
    )
    .groupBy(receiptItems.supplyId);
  const fromTransfers = await tx
    .select({
      supplyId: branchTransferItems.supplyId,
      total: sql<number>`coalesce(sum(${branchTransferItems.quantity}), 0)`,
    })
    .from(branchTransferItems)
    .innerJoin(branchTransfers, eq(branchTransferItems.transferId, branchTransfers.id))
    .where(
      and(
        eq(branchTransfers.acceptedInventoryDayId, day.id),
        eq(branchTransfers.status, "accepted"),
      ),
    )
    .groupBy(branchTransferItems.supplyId);

  const totals = new Map<string, number>();
  for (const row of [...fromReceipts, ...fromTransfers]) {
    const sum = BigInt(totals.get(row.supplyId) ?? 0) + BigInt(Number(row.total));
    // Throws past the safe range: no real day receives that much.
    totals.set(row.supplyId, assertSafeStoredQuantity(Number(sum)));
  }
  return totals;
}
