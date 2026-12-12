import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { BranchViewer } from "../../branches/entities/branch.js";
import type { Transfer } from "../entities/transfer.js";
import type { AcceptError, TransferRepo } from "../interfaces/transfer-repo.js";

export const AcceptTransferRequest = z
  .object({ businessDate: z.iso.date() })
  .openapi("AcceptTransfer");

/** Accepts a transfer into the destination branch's inventory. */
export function acceptTransferUseCase(
  transferId: string,
  actorId: string,
  data: z.infer<typeof AcceptTransferRequest>,
  viewer: BranchViewer,
  deps: { transferRepo: TransferRepo },
): Promise<Result<Transfer, AcceptError>> {
  return deps.transferRepo.accept(transferId, actorId, data.businessDate, viewer);
}
