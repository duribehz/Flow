import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import { daysInRange, type AnalyticsQuery, type AnalyticsSummary } from "./analytics.dto.js";
import { AnalyticsRepo } from "./analytics.repo.js";

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export async function getAnalyticsSummaryUseCase(
  query: AnalyticsQuery,
  db: Executor = DB,
): Promise<AnalyticsSummary> {
  const repo = new AnalyticsRepo(db);
  // Sequential on purpose: inside a transaction all queries share one connection.
  const expensesTotals = await repo.expensesTotals(query);
  const expensesByBranch = await repo.expensesByBranch(query);
  const expensesByDay = await repo.expensesByDay(query);
  const byPurpose = await repo.merchandiseByUsagePurpose(query);
  const merchandiseByBranch = await repo.merchandiseByBranch(query);
  const merchandiseByDay = await repo.merchandiseByDay(query);
  const branchNames = await repo.branchNames();

  const byBranch = new Map<string, { expenses: number; merchandise: number }>();
  const branchEntry = (id: string) => {
    let entry = byBranch.get(id);
    if (!entry) byBranch.set(id, (entry = { expenses: 0, merchandise: 0 }));
    return entry;
  };
  for (const row of expensesByBranch) branchEntry(row.branchId).expenses += row.amount;
  for (const row of merchandiseByBranch) branchEntry(row.branchId).merchandise += row.amount;
  const names = new Map(branchNames.map((branch) => [branch.id, branch.name]));

  const expensesPerDay = new Map(expensesByDay.map((row) => [row.date, row.amount]));
  const merchandisePerDay = new Map(merchandiseByDay.map((row) => [row.date, row.amount]));
  const byDay = Array.from({ length: daysInRange(query.from, query.to) }, (_, index) => {
    const date = addDays(query.from, index);
    return {
      date,
      expenses: expensesPerDay.get(date) ?? 0,
      merchandise: merchandisePerDay.get(date) ?? 0,
    };
  });

  return {
    from: query.from,
    to: query.to,
    expensesTotal: expensesTotals.amount,
    expensesCount: expensesTotals.count,
    merchandiseTotal: byPurpose.reduce((sum, row) => sum + row.amount, 0),
    byUsagePurpose: byPurpose
      .map((row) => ({ id: row.id, name: row.name ?? "Sin propósito", amount: row.amount }))
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    byBranch: [...byBranch.entries()]
      .map(([id, totals]) => ({ id, name: names.get(id) ?? "Sucursal", ...totals }))
      .filter((row) => row.expenses + row.merchandise > 0)
      .sort((a, b) => b.expenses + b.merchandise - (a.expenses + a.merchandise)),
    byDay,
  };
}
