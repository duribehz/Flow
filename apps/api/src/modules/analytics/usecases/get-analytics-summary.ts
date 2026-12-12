import { z } from "@hono/zod-openapi";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import {
  buildSummary,
  isValidRange,
  MAX_RANGE_DAYS,
  type AnalyticsSummary,
} from "../entities/summary.js";
import type { AnalyticsRepo } from "../interfaces/analytics-repo.js";

export const AnalyticsSummaryQuery = z
  .object({
    from: z.iso.date().openapi({ param: { name: "from", in: "query" }, example: "2026-12-01" }),
    to: z.iso.date().openapi({ param: { name: "to", in: "query" }, example: "2026-12-31" }),
    branchId: z
      .uuid()
      .optional()
      .openapi({ param: { name: "branchId", in: "query" } }),
  })
  .refine(({ from, to }) => isValidRange(from, to), {
    message: `"from" must not be after "to" and the range must be at most ${MAX_RANGE_DAYS} days`,
  });

export const AnalyticsSummaryResponse = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
    expensesTotal: moneyCentsSchema,
    expensesCount: z.number().int(),
    merchandiseTotal: moneyCentsSchema,
    byUsagePurpose: z.array(
      z.object({ id: z.uuid().nullable(), name: z.string(), amount: moneyCentsSchema }),
    ),
    byBranch: z.array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        expenses: moneyCentsSchema,
        merchandise: moneyCentsSchema,
      }),
    ),
    byDay: z.array(
      z.object({ date: z.iso.date(), expenses: moneyCentsSchema, merchandise: moneyCentsSchema }),
    ),
  })
  .openapi("AnalyticsSummary");

/** Spending statistics of a date range, optionally for one branch. */
export async function getAnalyticsSummaryUseCase(
  query: z.infer<typeof AnalyticsSummaryQuery>,
  deps: { analyticsRepo: AnalyticsRepo },
): Promise<AnalyticsSummary> {
  return buildSummary(query, await deps.analyticsRepo.findTotals(query));
}
