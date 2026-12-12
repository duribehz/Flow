import { z } from "@hono/zod-openapi";

import type { BranchViewer } from "../../branches/entities/branch.js";
import { RECEIPT_STATUSES, type ReceiptDetail } from "../entities/receipt.js";
import type { ReceiptRepo } from "../interfaces/receipt-repo.js";
import { scopedBranchId } from "./common.js";

export const ListReceiptsQuery = z.object({
  status: z.enum(RECEIPT_STATUSES).optional(),
  branchId: z.uuid().optional(),
});

export type ListReceiptsQuery = z.infer<typeof ListReceiptsQuery>;

export function listReceiptsUseCase(
  query: ListReceiptsQuery,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<ReceiptDetail[]> {
  return deps.receiptRepo.findAll({ ...query, branchId: scopedBranchId(viewer, query.branchId) });
}
