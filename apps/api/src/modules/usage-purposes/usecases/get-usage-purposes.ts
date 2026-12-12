import { z } from "@hono/zod-openapi";

import type { UsagePurpose } from "../entities/usage-purpose.js";
import type { UsagePurposeRepo } from "../interfaces/usage-purpose-repo.js";

export const GetUsagePurposesQuery = z.object({
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type GetUsagePurposesQuery = z.infer<typeof GetUsagePurposesQuery>;

export function getUsagePurposesUseCase(
  filters: GetUsagePurposesQuery,
  deps: { usagePurposeRepo: UsagePurposeRepo },
): Promise<UsagePurpose[]> {
  return deps.usagePurposeRepo.findAll(filters);
}
