import { z } from "@hono/zod-openapi";

import { moneyCentsSchema } from "@/shared/domain/quantities.js";

const MAX_RANGE_DAYS = 366;

export function daysInRange(from: string, to: string) {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  );
}

export const analyticsQueryDto = z
  .object({
    from: z.iso.date().openapi({ param: { name: "from", in: "query" }, example: "2026-12-01" }),
    to: z.iso.date().openapi({ param: { name: "to", in: "query" }, example: "2026-12-31" }),
    branchId: z
      .uuid()
      .optional()
      .openapi({ param: { name: "branchId", in: "query" } }),
  })
  .refine(({ from, to }) => from <= to && daysInRange(from, to) <= MAX_RANGE_DAYS, {
    message: `"from" must not be after "to" and the range must be at most ${MAX_RANGE_DAYS} days`,
  });

export const analyticsSummaryDto = z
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

export type AnalyticsQuery = z.infer<typeof analyticsQueryDto>;
export type AnalyticsSummary = z.infer<typeof analyticsSummaryDto>;
