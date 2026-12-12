import { z } from "@hono/zod-openapi";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import { TRANSFER_STATUSES, type Transfer } from "../entities/transfer.js";

export const TransferResponse = z
  .object({
    id: z.uuid(),
    transferNumber: z.string(),
    fromBranch: z.object({ id: z.uuid(), name: z.string() }),
    toBranch: z.object({ id: z.uuid(), name: z.string() }),
    sentBusinessDate: z.iso.date(),
    status: z.enum(TRANSFER_STATUSES),
    sentBy: z.object({ id: z.uuid(), userName: z.string() }),
    acceptedBy: z.object({ id: z.uuid(), userName: z.string() }).nullable(),
    acceptedInventoryDayId: z.uuid().nullable(),
    sentAt: z.iso.datetime(),
    acceptedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
    items: z.array(
      z.object({
        id: z.uuid(),
        supply: z.object({
          id: z.uuid(),
          sku: z.string(),
          name: z.string(),
          unit: z.object({ symbol: z.string() }),
        }),
        quantity: storedQuantitySchema,
      }),
    ),
  })
  .openapi("Transfer");

export const TransferBranchOptionResponse = z
  .object({ id: z.uuid(), name: z.string() })
  .openapi("TransferBranchOption");

export function toTransferResponse(transfer: Transfer) {
  return {
    ...transfer,
    sentAt: transfer.sentAt.toISOString(),
    acceptedAt: transfer.acceptedAt?.toISOString() ?? null,
    createdAt: transfer.createdAt.toISOString(),
  };
}
