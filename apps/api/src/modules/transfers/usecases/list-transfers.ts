import { z } from "@hono/zod-openapi";

import { seesAllBranches, type BranchViewer } from "../../branches/entities/branch.js";
import { TRANSFER_DIRECTIONS, TRANSFER_STATUSES, type Transfer } from "../entities/transfer.js";
import type { TransferRepo } from "../interfaces/transfer-repo.js";

export const ListTransfersQuery = z.object({
  direction: z.enum(TRANSFER_DIRECTIONS).optional(),
  status: z.enum(TRANSFER_STATUSES).optional(),
});

export type ListTransfersQuery = z.infer<typeof ListTransfersQuery>;

/** A manager sees what their branch sent or received; the direction narrows it to one side. */
export function listTransfersUseCase(
  query: ListTransfersQuery,
  viewer: BranchViewer,
  deps: { transferRepo: TransferRepo },
): Promise<Transfer[]> {
  const branchId = seesAllBranches(viewer) ? undefined : (viewer.branchId ?? undefined);
  return deps.transferRepo.findAll({ ...query, branchId });
}

/** Branches a transfer can go to. */
export function listTransferBranchOptionsUseCase(deps: { transferRepo: TransferRepo }) {
  return deps.transferRepo.findBranchOptions();
}
