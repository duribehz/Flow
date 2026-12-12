import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import type { State } from "@/infrastructure/http/state.js";
import type { AnalyticsRange, SpendingTotals } from "../entities/summary.js";
import type { AnalyticsRepo } from "../interfaces/analytics-repo.js";

const branchId = "20000000-0000-4000-8000-000000000001";
const totals: SpendingTotals = {
  expenses: { amount: 450000, count: 1 },
  expensesByBranch: [{ branchId, amount: 450000 }],
  expensesByDay: [{ date: "2026-12-01", amount: 450000 }],
  merchandiseByUsagePurpose: [{ id: null, name: null, amount: 120000 }],
  merchandiseByBranch: [{ branchId, amount: 120000 }],
  merchandiseByDay: [{ date: "2026-12-02", amount: 120000 }],
  branchNames: [{ id: branchId, name: "Centro" }],
};

// Only the Drizzle repo is replaced: the route runs the real use case and summary rules.
const analyticsRepo = {
  findTotals: mock(async (_range: AnalyticsRange) => totals),
} satisfies AnalyticsRepo;

mock.module("../repositories/analytics-repo.js", () => ({
  DrizzleAnalyticsRepo: function () {
    return analyticsRepo;
  },
}));

const { analyticsRouter } = await import("../routers/analytics.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    await next();
  });
  app.route("/v1/analytics", analyticsRouter);
  return app;
}

beforeEach(() => analyticsRepo.findTotals.mockClear());

describe("analytics routes", () => {
  test("returns the summary for a date range and branch", async () => {
    const response = await createTestApp().request(
      `/v1/analytics/summary?from=2026-12-01&to=2026-12-02&branchId=${branchId}`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        from: "2026-12-01",
        to: "2026-12-02",
        expensesTotal: 450000,
        expensesCount: 1,
        merchandiseTotal: 120000,
        byUsagePurpose: [{ id: null, name: "Sin propósito", amount: 120000 }],
        byBranch: [{ id: branchId, name: "Centro", expenses: 450000, merchandise: 120000 }],
        byDay: [
          { date: "2026-12-01", expenses: 450000, merchandise: 0 },
          { date: "2026-12-02", expenses: 0, merchandise: 120000 },
        ],
      },
    });
    expect(analyticsRepo.findTotals).toHaveBeenLastCalledWith({
      from: "2026-12-01",
      to: "2026-12-02",
      branchId,
    });
  });

  test("rejects inverted, too long or malformed ranges", async () => {
    const app = createTestApp();
    for (const query of [
      "from=2026-12-02&to=2026-12-01",
      "from=2025-01-01&to=2026-12-31",
      "from=2026-12-01",
      "from=hoy&to=2026-12-01",
    ]) {
      const response = await app.request(`/v1/analytics/summary?${query}`);
      expect(response.status).toBe(400);
    }
    expect(analyticsRepo.findTotals).not.toHaveBeenCalled();
  });
});
