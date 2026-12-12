import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import type { ReceiptDetail } from "../entities/receipt.js";
import type { ChangeReceiptError, ReceiptRepo } from "../interfaces/receipt-repo.js";
import { findAccessibleReceipt } from "./common.js";

export const UpdateReceiptNotesRequest = z
  .object({ notes: z.string().trim().min(1).max(2000).nullable() })
  .openapi("UpdateReceiptNotes");

export async function updateReceiptNotesUseCase(
  receiptId: string,
  notes: string | null,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<ReceiptDetail, ChangeReceiptError | BranchForbiddenError>> {
  const receipt = await findAccessibleReceipt(deps.receiptRepo, receiptId, viewer);
  if (receipt.isErr()) return receipt;
  return deps.receiptRepo.updateNotes(receiptId, notes);
}
