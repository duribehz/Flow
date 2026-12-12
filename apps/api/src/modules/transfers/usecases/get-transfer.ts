import { Err, Ok, type Result } from "oxide.ts";

import type { BranchViewer } from "../../branches/entities/branch.js";
import {
  checkVisible,
  TransferNotFoundError,
  type Transfer,
  type TransferOutOfBranchError,
} from "../entities/transfer.js";
import type { TransferRepo } from "../interfaces/transfer-repo.js";

export async function getTransferUseCase(
  transferId: string,
  viewer: BranchViewer,
  deps: { transferRepo: TransferRepo },
): Promise<Result<Transfer, TransferNotFoundError | TransferOutOfBranchError>> {
  const transfer = await deps.transferRepo.findById(transferId);
  if (!transfer) return Err(new TransferNotFoundError());
  const visible = checkVisible(viewer, transfer);
  return visible.isErr() ? visible : Ok(transfer);
}
