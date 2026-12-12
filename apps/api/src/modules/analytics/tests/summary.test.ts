import { describe, expect, test } from "bun:test";

import {
  buildSummary,
  daysInRange,
  isValidRange,
  type SpendingTotals,
} from "../entities/summary.js";

const centro = "20000000-0000-4000-8000-000000000001";
const norte = "20000000-0000-4000-8000-000000000002";
const purpose = "30000000-0000-4000-8000-000000000001";
const empty: SpendingTotals = {
  expenses: { amount: 0, count: 0 },
  expensesByBranch: [],
  expensesByDay: [],
  merchandiseByUsagePurpose: [],
  merchandiseByBranch: [],
  merchandiseByDay: [],
  branchNames: [],
};

describe("analytics summary", () => {
  test("ranges are inclusive, forward and at most 366 days", () => {
    expect(daysInRange("2026-12-01", "2026-12-01")).toBe(1);
    expect(daysInRange("2026-02-27", "2026-03-02")).toBe(4);
    expect(isValidRange("2026-01-01", "2026-12-31")).toBe(true);
    expect(isValidRange("2026-12-02", "2026-12-01")).toBe(false);
    expect(isValidRange("2025-01-01", "2026-01-02")).toBe(false);
  });

  test("fills every day of the range, even across months", () => {
    const summary = buildSummary({ from: "2026-11-30", to: "2026-12-01" }, empty);

    expect(summary.byDay).toEqual([
      { date: "2026-11-30", expenses: 0, merchandise: 0 },
      { date: "2026-12-01", expenses: 0, merchandise: 0 },
    ]);
  });

  test("keeps purposes and branches that spent something, biggest first", () => {
    const summary = buildSummary(
      { from: "2026-12-01", to: "2026-12-01" },
      {
        ...empty,
        expensesByBranch: [{ branchId: centro, amount: 100 }],
        merchandiseByBranch: [
          { branchId: norte, amount: 500 },
          { branchId: centro, amount: 0 },
        ],
        merchandiseByUsagePurpose: [
          { id: purpose, name: "Cocina", amount: 200 },
          { id: null, name: null, amount: 300 },
          { id: "30000000-0000-4000-8000-000000000002", name: "Barra", amount: 0 },
        ],
        branchNames: [{ id: norte, name: "Norte" }],
      },
    );

    expect(summary.merchandiseTotal).toBe(500);
    expect(summary.byUsagePurpose).toEqual([
      { id: null, name: "Sin propósito", amount: 300 },
      { id: purpose, name: "Cocina", amount: 200 },
    ]);
    expect(summary.byBranch).toEqual([
      { id: norte, name: "Norte", expenses: 0, merchandise: 500 },
      { id: centro, name: "Sucursal", expenses: 100, merchandise: 0 },
    ]);
  });
});
