import type { Result } from "oxide.ts";

import type { ReplenishmentDetail } from "../entities/replenishment.js";
import type { ReplenishmentRepo, SubmitError } from "../interfaces/replenishment-repo.js";

/** Submits a draft. The branch starts its receipt by hand when the order arrives. */
export function submitReplenishmentUseCase(
  replenishmentId: string,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, SubmitError>> {
  return deps.replenishmentRepo.submit(replenishmentId);
}
