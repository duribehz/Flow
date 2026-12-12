import { Err, Ok, type Result } from "oxide.ts";

import { ReplenishmentNotFoundError, type ReplenishmentDetail } from "../entities/replenishment.js";
import type { ReplenishmentRepo } from "../interfaces/replenishment-repo.js";

export async function getReplenishmentUseCase(
  replenishmentId: string,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, ReplenishmentNotFoundError>> {
  const request = await deps.replenishmentRepo.findById(replenishmentId);
  return request
    ? Ok(request)
    : Err(new ReplenishmentNotFoundError("Replenishment request not found"));
}
