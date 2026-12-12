import type { Result } from "oxide.ts";

import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import type { ReceiptDetail } from "../entities/receipt.js";
import type { CompleteReceiptError, ReceiptRepo } from "../interfaces/receipt-repo.js";
import { findAccessibleReceipt } from "./common.js";

/** Completes a receipt and posts what arrived in good condition to inventory. */
export async function completeReceiptUseCase(
  receiptId: string,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<ReceiptDetail, CompleteReceiptError | BranchForbiddenError>> {
  const receipt = await findAccessibleReceipt(deps.receiptRepo, receiptId, viewer);
  if (receipt.isErr()) return receipt;
  return deps.receiptRepo.complete(receiptId);
}
