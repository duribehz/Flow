import type { AnalyticsRange, SpendingTotals } from "../entities/summary.js";

export interface AnalyticsRepo {
  /** Expense and merchandise totals of the range, grouped every way the summary needs. */
  findTotals(range: AnalyticsRange): Promise<SpendingTotals>;
}
