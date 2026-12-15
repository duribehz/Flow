import { z } from "@hono/zod-openapi";

import type { BranchViewer } from "../../branches/entities/branch.js";
import type { ReceivableOrder } from "../entities/receipt.js";
import type { ReceiptRepo } from "../interfaces/receipt-repo.js";
import { scopedBranchId } from "./common.js";

export const ListReceivableOrdersQuery = z.object({ branchId: z.uuid().optional() });

export const ReceivableOrderResponse = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    branch: z.object({ id: z.uuid(), name: z.string() }),
    requestedBy: z.object({ id: z.uuid(), userName: z.string() }),
    submittedAt: z.iso.datetime().nullable(),
  })
  .openapi("ReceivableOrder");

/** Submitted orders waiting for their receipt, limited to the viewer's branch for managers. */
export function listReceivableOrdersUseCase(
  query: z.infer<typeof ListReceivableOrdersQuery>,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<ReceivableOrder[]> {
  return deps.receiptRepo.findReceivable({ branchId: scopedBranchId(viewer, query.branchId) });
}

export function toReceivableOrderResponse(order: ReceivableOrder) {
  return { ...order, submittedAt: order.submittedAt?.toISOString() ?? null };
}
