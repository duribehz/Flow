/** Spending over a range of days: "expenses" are the Gastos module, "merchandise" is what completed receipts brought in. */

export const MAX_RANGE_DAYS = 366;

/** Inclusive dates; `branchId` narrows to one branch. */
export type AnalyticsRange = { from: string; to: string; branchId?: string };

export type AnalyticsSummary = {
  from: string;
  to: string;
  expensesTotal: number;
  expensesCount: number;
  merchandiseTotal: number;
  byUsagePurpose: { id: string | null; name: string; amount: number }[];
  byBranch: { id: string; name: string; expenses: number; merchandise: number }[];
  byDay: { date: string; expenses: number; merchandise: number }[];
};

/** Raw totals, as the database groups them. */
export type SpendingTotals = {
  expenses: { amount: number; count: number };
  expensesByBranch: { branchId: string; amount: number }[];
  expensesByDay: { date: string; amount: number }[];
  merchandiseByUsagePurpose: { id: string | null; name: string | null; amount: number }[];
  merchandiseByBranch: { branchId: string; amount: number }[];
  merchandiseByDay: { date: string; amount: number }[];
  branchNames: { id: string; name: string }[];
};

export function daysInRange(from: string, to: string) {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  );
}

/** A range is valid when it does not run backwards and spans at most `MAX_RANGE_DAYS`. */
export function isValidRange(from: string, to: string) {
  return from <= to && daysInRange(from, to) <= MAX_RANGE_DAYS;
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/**
 * The summary of a range: every day of it (zero when nothing happened), and the purposes and
 * branches that spent something, biggest first.
 */
export function buildSummary(range: AnalyticsRange, totals: SpendingTotals): AnalyticsSummary {
  const byBranch = new Map<string, { expenses: number; merchandise: number }>();
  const branchEntry = (id: string) => {
    let entry = byBranch.get(id);
    if (!entry) byBranch.set(id, (entry = { expenses: 0, merchandise: 0 }));
    return entry;
  };
  for (const row of totals.expensesByBranch) branchEntry(row.branchId).expenses += row.amount;
  for (const row of totals.merchandiseByBranch) branchEntry(row.branchId).merchandise += row.amount;
  const names = new Map(totals.branchNames.map((branch) => [branch.id, branch.name]));

  const expensesPerDay = new Map(totals.expensesByDay.map((row) => [row.date, row.amount]));
  const merchandisePerDay = new Map(totals.merchandiseByDay.map((row) => [row.date, row.amount]));
  const byDay = Array.from({ length: daysInRange(range.from, range.to) }, (_, index) => {
    const date = addDays(range.from, index);
    return {
      date,
      expenses: expensesPerDay.get(date) ?? 0,
      merchandise: merchandisePerDay.get(date) ?? 0,
    };
  });

  const purposes = totals.merchandiseByUsagePurpose;
  return {
    from: range.from,
    to: range.to,
    expensesTotal: totals.expenses.amount,
    expensesCount: totals.expenses.count,
    merchandiseTotal: purposes.reduce((sum, row) => sum + row.amount, 0),
    byUsagePurpose: purposes
      .map((row) => ({ id: row.id, name: row.name ?? "Sin propósito", amount: row.amount }))
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    byBranch: [...byBranch.entries()]
      .map(([id, amounts]) => ({ id, name: names.get(id) ?? "Sucursal", ...amounts }))
      .filter((row) => row.expenses + row.merchandise > 0)
      .sort((a, b) => b.expenses + b.merchandise - (a.expenses + a.merchandise)),
    byDay,
  };
}
