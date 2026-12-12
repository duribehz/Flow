import type { Result } from "oxide.ts";

import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import type { ReceiptDetail, ReceiptNotFoundError } from "../entities/receipt.js";
import type { ReceiptRepo } from "../interfaces/receipt-repo.js";
import { findAccessibleReceipt } from "./common.js";

export function getReceiptUseCase(
  receiptId: string,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<ReceiptDetail, ReceiptNotFoundError | BranchForbiddenError>> {
  return findAccessibleReceipt(deps.receiptRepo, receiptId, viewer);
}
