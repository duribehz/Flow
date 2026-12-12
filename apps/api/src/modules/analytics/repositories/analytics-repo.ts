import { and, eq, gte, lte, sql, type AnyColumn } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { branches } from "../../branches/schema/branches.js";
import { expenses } from "../../expenses/schema/expenses.js";
import { inventoryDays } from "../../inventory/schema/inventory.js";
import { receiptItems, receipts } from "../../receipts/schema/receipts.js";
import { replenishmentRequestItems } from "../../replenishments/schema/replenishments.js";
import { shipmentItems } from "../../shipments/schema/shipments.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";
import type { AnalyticsRange, SpendingTotals } from "../entities/summary.js";
import type { AnalyticsRepo } from "../interfaces/analytics-repo.js";

const total = (column: AnyColumn) => sql<string>`coalesce(sum(${column}), 0)`.mapWith(Number);

export class DrizzleAnalyticsRepo implements AnalyticsRepo {
  constructor(private readonly conn: Executor) {}

  async findTotals(range: AnalyticsRange): Promise<SpendingTotals> {
    // Sequential on purpose: inside a transaction all queries share one connection.
    return {
      expenses: await this.expensesTotals(range),
      expensesByBranch: await this.expensesByBranch(range),
      expensesByDay: await this.expensesByDay(range),
      merchandiseByUsagePurpose: await this.merchandiseByUsagePurpose(range),
      merchandiseByBranch: await this.merchandiseByBranch(range),
      merchandiseByDay: await this.merchandiseByDay(range),
      branchNames: await this.branchNames(),
    };
  }

  private expensesWhere({ from, to, branchId }: AnalyticsRange) {
    return and(
      gte(expenses.expenseDate, from),
      lte(expenses.expenseDate, to),
      branchId ? eq(expenses.branchId, branchId) : undefined,
    );
  }

  private merchandiseWhere({ from, to, branchId }: AnalyticsRange) {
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

  private async expensesTotals(query: AnalyticsRange) {
    const [row] = await this.conn
      .select({ amount: total(expenses.amount), count: sql<string>`count(*)`.mapWith(Number) })
      .from(expenses)
      .where(this.expensesWhere(query));
    return row ?? { amount: 0, count: 0 };
  }

  private expensesByBranch(query: AnalyticsRange) {
    return this.conn
      .select({ branchId: expenses.branchId, amount: total(expenses.amount) })
      .from(expenses)
      .where(this.expensesWhere(query))
      .groupBy(expenses.branchId);
  }

  private expensesByDay(query: AnalyticsRange) {
    return this.conn
      .select({ date: expenses.expenseDate, amount: total(expenses.amount) })
      .from(expenses)
      .where(this.expensesWhere(query))
      .groupBy(expenses.expenseDate);
  }

  private merchandiseByUsagePurpose(query: AnalyticsRange) {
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

  private merchandiseByBranch(query: AnalyticsRange) {
    return this.conn
      .select({ branchId: receipts.branchId, ...this.merchandise() })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .innerJoin(inventoryDays, eq(receipts.inventoryDayId, inventoryDays.id))
      .where(this.merchandiseWhere(query))
      .groupBy(receipts.branchId);
  }

  private merchandiseByDay(query: AnalyticsRange) {
    return this.conn
      .select({ date: inventoryDays.businessDate, ...this.merchandise() })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .innerJoin(inventoryDays, eq(receipts.inventoryDayId, inventoryDays.id))
      .where(this.merchandiseWhere(query))
      .groupBy(inventoryDays.businessDate);
  }

  private branchNames() {
    return this.conn.select({ id: branches.id, name: branches.name }).from(branches);
  }
}
