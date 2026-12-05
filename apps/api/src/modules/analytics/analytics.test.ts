import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/shared/errors/error-handler.js";
import type { Executor } from "@/shared/infrastructure/database/client.js";
import type { State } from "@/shared/infrastructure/http/state.js";

const branchId = "20000000-0000-4000-8000-000000000001";
const summary = {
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
};
const getAnalyticsSummaryUseCase = mock(async () => summary);

mock.module("./analytics.usecases.js", () => ({ getAnalyticsSummaryUseCase }));

const { analyticsRouter } = await import("./analytics.router.js");
const testDb = {} as Executor;

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", testDb);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/analytics", analyticsRouter);
  return app;
}

beforeEach(() => getAnalyticsSummaryUseCase.mockClear());

describe("analytics routes", () => {
  test("returns the summary for a date range and branch", async () => {
    const response = await createTestApp().request(
      `/v1/analytics/summary?from=2026-12-01&to=2026-12-02&branchId=${branchId}`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: summary });
    expect(getAnalyticsSummaryUseCase).toHaveBeenCalledWith(
      { from: "2026-12-01", to: "2026-12-02", branchId },
      testDb,
    );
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
    expect(getAnalyticsSummaryUseCase).not.toHaveBeenCalled();
  });
});
