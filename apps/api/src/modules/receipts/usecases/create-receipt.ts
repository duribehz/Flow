import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { BranchViewer } from "../../branches/entities/branch.js";
import type { ReceiptDetail } from "../entities/receipt.js";
import type { CreateReceiptError, ReceiptRepo } from "../interfaces/receipt-repo.js";

export const CreateReceiptRequest = z
  .object({
    businessDate: z.iso.date(),
    notes: z.string().trim().min(1).max(2000).nullable().optional(),
  })
  .openapi("CreateReceipt");

export type CreateReceiptRequest = z.infer<typeof CreateReceiptRequest>;

/** Starts receiving a dispatched shipment. */
export function createReceiptUseCase(
  shipmentId: string,
  actorId: string,
  data: CreateReceiptRequest,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<ReceiptDetail, CreateReceiptError>> {
  return deps.receiptRepo.createFromShipment(shipmentId, actorId, data, viewer);
}
