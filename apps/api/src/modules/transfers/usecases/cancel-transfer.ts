import type { Result } from "oxide.ts";

import type { BranchViewer } from "../../branches/entities/branch.js";
import type { Transfer } from "../entities/transfer.js";
import type { CancelError, TransferRepo } from "../interfaces/transfer-repo.js";

/** Cancels a pending transfer, giving its stock back to the source branch. */
export function cancelTransferUseCase(
  transferId: string,
  actorId: string,
  viewer: BranchViewer,
  deps: { transferRepo: TransferRepo },
): Promise<Result<Transfer, CancelError>> {
  return deps.transferRepo.cancel(transferId, actorId, viewer);
}
