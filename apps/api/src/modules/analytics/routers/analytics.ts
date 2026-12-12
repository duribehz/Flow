import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema } from "@/infrastructure/http/contracts.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleAnalyticsRepo } from "../repositories/analytics-repo.js";
import {
  AnalyticsSummaryQuery,
  AnalyticsSummaryResponse,
  getAnalyticsSummaryUseCase,
} from "../usecases/get-analytics-summary.js";

// Managers are kept out by the role middleware: /v1/analytics is not in their allowed list.
export const analyticsRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

analyticsRouter.openapi(
  createRoute({
    method: "get",
    path: "/summary",
    operationId: "getAnalyticsSummary",
    tags: ["Analytics"],
    summary: "Spending statistics for a date range",
    request: { query: AnalyticsSummaryQuery },
    responses: {
      200: {
        description: "Spending summary",
        content: { "application/json": { schema: z.object({ data: AnalyticsSummaryResponse }) } },
      },
      400: {
        description: "Invalid range",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const summary = await getAnalyticsSummaryUseCase(context.req.valid("query"), {
      analyticsRepo: new DrizzleAnalyticsRepo(context.get("db")),
    });
    return context.json({ data: summary }, 200);
  },
);
