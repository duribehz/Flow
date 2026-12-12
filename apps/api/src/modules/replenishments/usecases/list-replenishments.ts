import type { DraftReplenishment, SubmittedReplenishment } from "../entities/replenishment.js";
import type { ReplenishmentRepo } from "../interfaces/replenishment-repo.js";

/** Requests waiting at the warehouse. */
export function listSubmittedReplenishmentsUseCase(deps: {
  replenishmentRepo: ReplenishmentRepo;
}): Promise<SubmittedReplenishment[]> {
  return deps.replenishmentRepo.findSubmitted();
}

/** Requests still being written by their branches. */
export function listDraftReplenishmentsUseCase(deps: {
  replenishmentRepo: ReplenishmentRepo;
}): Promise<DraftReplenishment[]> {
  return deps.replenishmentRepo.findDrafts();
}
