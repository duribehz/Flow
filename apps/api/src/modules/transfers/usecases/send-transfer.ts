import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { BranchViewer } from "../../branches/entities/branch.js";
import type { Transfer } from "../entities/transfer.js";
import type { SendError, TransferRepo } from "../interfaces/transfer-repo.js";

export const CreateTransferRequest = z
  .object({
    fromBranchId: z.uuid().optional(),
    toBranchId: z.uuid(),
    businessDate: z.iso.date(),
    items: z
      .array(z.object({ supplyId: z.uuid(), quantity: storedQuantitySchema.positive() }))
      .min(1),
  })
  .refine((input) => !input.fromBranchId || input.fromBranchId !== input.toBranchId, {
    message: "A transfer must go to a different branch",
    path: ["toBranchId"],
  })
  .refine(
    (input) => new Set(input.items.map((item) => item.supplyId)).size === input.items.length,
    { message: "Each item may appear only once in a transfer", path: ["items"] },
  )
  .openapi("CreateTransfer");

export type CreateTransferRequest = z.infer<typeof CreateTransferRequest>;

/** Sends stock to another branch, taking it out of the source branch's inventory. */
export function sendTransferUseCase(
  senderId: string,
  data: CreateTransferRequest,
  viewer: BranchViewer,
  deps: { transferRepo: TransferRepo },
): Promise<Result<Transfer, SendError>> {
  return deps.transferRepo.send(senderId, data, viewer);
}
