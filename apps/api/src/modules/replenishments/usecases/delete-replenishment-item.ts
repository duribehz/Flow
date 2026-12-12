import type { Result } from "oxide.ts";

import type {
  ReplenishmentDetail,
  ReplenishmentItemNotFoundError,
} from "../entities/replenishment.js";
import type { DraftChangeError, ReplenishmentRepo } from "../interfaces/replenishment-repo.js";

export function deleteReplenishmentItemUseCase(
  replenishmentId: string,
  itemId: string,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, DraftChangeError | ReplenishmentItemNotFoundError>> {
  return deps.replenishmentRepo.deleteItem(replenishmentId, itemId);
}
