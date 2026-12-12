import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import { RECEIPT_CONDITIONS, type ReceiptDetail } from "../entities/receipt.js";
import type { CheckReceiptItemError, ReceiptRepo } from "../interfaces/receipt-repo.js";
import { findAccessibleReceipt } from "./common.js";

export const UpdateReceiptItemRequest = z
  .object({
    receivedQuantity: storedQuantitySchema,
    unitId: z
      .uuid()
      .nullable()
      .optional()
      .describe(
        "Unit receivedQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
      ),
    condition: z.enum(RECEIPT_CONDITIONS),
  })
  .openapi("UpdateReceiptItem");

export type UpdateReceiptItemRequest = z.infer<typeof UpdateReceiptItemRequest>;

/** Records how much of an item arrived and in what condition. */
export async function updateReceiptItemUseCase(
  receiptId: string,
  itemId: string,
  data: UpdateReceiptItemRequest,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<ReceiptDetail, CheckReceiptItemError | BranchForbiddenError>> {
  const receipt = await findAccessibleReceipt(deps.receiptRepo, receiptId, viewer);
  if (receipt.isErr()) return receipt;
  return deps.receiptRepo.checkItem(receiptId, itemId, data);
}
