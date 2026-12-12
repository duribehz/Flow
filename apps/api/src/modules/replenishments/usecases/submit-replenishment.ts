import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { ReplenishmentDetail } from "../entities/replenishment.js";
import type { ReplenishmentRepo, SubmitError } from "../interfaces/replenishment-repo.js";

export const SubmitReplenishmentRequest = z
  .object({ businessDate: z.iso.date() })
  .openapi("SubmitReplenishment");

/** Submits a draft: the warehouse ships it and the branch starts receiving it. */
export function submitReplenishmentUseCase(
  replenishmentId: string,
  actorId: string,
  data: z.infer<typeof SubmitReplenishmentRequest>,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, SubmitError>> {
  return deps.replenishmentRepo.submit(replenishmentId, actorId, data.businessDate);
}
