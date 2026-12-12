import { Err, Ok, type Result } from "oxide.ts";

import {
  checkBranchAccess,
  type BranchForbiddenError,
  type BranchViewer,
} from "../../branches/entities/branch.js";
import { ReceiptNotFoundError, type ReceiptDetail } from "../entities/receipt.js";
import type { ReceiptRepo } from "../interfaces/receipt-repo.js";

/** The receipt, when it exists and the viewer may work with its branch. */
export async function findAccessibleReceipt(
  receiptRepo: ReceiptRepo,
  receiptId: string,
  viewer: BranchViewer,
): Promise<Result<ReceiptDetail, ReceiptNotFoundError | BranchForbiddenError>> {
  const receipt = await receiptRepo.findById(receiptId);
  if (!receipt) return Err(new ReceiptNotFoundError());
  const access = checkBranchAccess(viewer, receipt.branch.id);
  return access.isErr() ? access : Ok(receipt);
}

/** A manager only sees their own branch's records, whatever filter they ask for. */
export function scopedBranchId(viewer: BranchViewer, requested: string | undefined) {
  return viewer.role === "manager" ? (viewer.branchId ?? undefined) : requested;
}
