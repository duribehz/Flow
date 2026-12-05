import { and, eq, gte, lte, sql, type AnyColumn } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import { branches } from "../branches/branches.schema.js";
import { expenses } from "../expenses/expenses.schema.js";
import { inventoryDays } from "../inventory/inventory.schema.js";
import { receiptItems, receipts } from "../receipts/receipts.schema.js";
import { replenishmentRequestItems } from "../replenishments/replenishments.schema.js";
import { shipmentItems } from "../shipments/shipments.schema.js";
import { usagePurposes } from "../usage-purposes/usage-purposes.schema.js";
import type { AnalyticsQuery } from "./analytics.dto.js";

const total = (column: AnyColumn) => sql<string>`coalesce(sum(${column}), 0)`.mapWith(Number);

/** Spending aggregates: "expenses" are the Gastos module, "merchandise" is what completed receipts brought in. */
export class AnalyticsRepo {
  constructor(private readonly conn: Executor) {}

  private expensesWhere({ from, to, branchId }: AnalyticsQuery) {
    return and(
      gte(expenses.expenseDate, from),
      lte(expenses.expenseDate, to),
      branchId ? eq(expenses.branchId, branchId) : undefined,
    );
  }

  private merchandiseWhere({ from, to, branchId }: AnalyticsQuery) {
    return and(
      eq(receipts.status, "completed"),
      gte(inventoryDays.businessDate, from),
      lte(inventoryDays.businessDate, to),
      branchId ? eq(receipts.branchId, branchId) : undefined,
    );
  }

  private merchandise() {
    return { amount: total(receiptItems.receivedAmount) };
  }

  async expensesTotals(query: AnalyticsQuery) {
    const [row] = await this.conn
      .select({ amount: total(expenses.amount), count: sql<string>`count(*)`.mapWith(Number) })
      .from(expenses)
      .where(this.expensesWhere(query));
    return row ?? { amount: 0, count: 0 };
  }

  expensesByBranch(query: AnalyticsQuery) {
    return this.conn
      .select({ branchId: expenses.branchId, amount: total(expenses.amount) })
      .from(expenses)
      .where(this.expensesWhere(query))
      .groupBy(expenses.branchId);
  }

  expensesByDay(query: AnalyticsQuery) {
    return this.conn
      .select({ date: expenses.expenseDate, amount: total(expenses.amount) })
      .from(expenses)
      .where(this.expensesWhere(query))
      .groupBy(expenses.expenseDate);
  }

  merchandiseByUsagePurpose(query: AnalyticsQuery) {
    return this.conn
      .select({ id: usagePurposes.id, name: usagePurposes.name, ...this.merchandise() })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .innerJoin(inventoryDays, eq(receipts.inventoryDayId, inventoryDays.id))
      .innerJoin(shipmentItems, eq(receiptItems.shipmentItemId, shipmentItems.id))
      .leftJoin(
        replenishmentRequestItems,
        eq(shipmentItems.replenishmentRequestItemId, replenishmentRequestItems.id),
      )
      .leftJoin(usagePurposes, eq(replenishmentRequestItems.usagePurposeId, usagePurposes.id))
      .where(this.merchandiseWhere(query))
      .groupBy(usagePurposes.id, usagePurposes.name);
  }

  merchandiseByBranch(query: AnalyticsQuery) {
    return this.conn
      .select({ branchId: receipts.branchId, ...this.merchandise() })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .innerJoin(inventoryDays, eq(receipts.inventoryDayId, inventoryDays.id))
      .where(this.merchandiseWhere(query))
      .groupBy(receipts.branchId);
  }

  merchandiseByDay(query: AnalyticsQuery) {
    return this.conn
      .select({ date: inventoryDays.businessDate, ...this.merchandise() })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .innerJoin(inventoryDays, eq(receipts.inventoryDayId, inventoryDays.id))
      .where(this.merchandiseWhere(query))
      .groupBy(inventoryDays.businessDate);
  }

  branchNames() {
    return this.conn.select({ id: branches.id, name: branches.name }).from(branches);
  }
}
