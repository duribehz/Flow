import { z } from "@hono/zod-openapi";

import { moneyCentsSchema, storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import { RECEIPT_CONDITIONS, RECEIPT_STATUSES, type ReceiptDetail } from "../entities/receipt.js";

export const ReceiptItemResponse = z
  .object({
    id: z.uuid(),
    shipmentItemId: z.uuid(),
    replenishmentRequestItemId: z.uuid(),
    supply: z.object({ id: z.uuid(), sku: z.string(), name: z.string() }),
    usagePurposeId: z.uuid(),
    usagePurposeName: z.string(),
    expectedQuantity: storedQuantitySchema,
    receivedQuantity: storedQuantitySchema,
    entryUnitId: z
      .uuid()
      .nullable()
      .describe("Unit the received quantity was captured in; null means the base unit."),
    entryUnitBaseQuantity: storedQuantitySchema.nullable(),
    requestedEntryUnitId: z
      .uuid()
      .nullable()
      .describe("Unit the order line was captured in; null means the base unit."),
    requestedEntryUnitBaseQuantity: storedQuantitySchema.nullable(),
    unitPriceAtReceipt: moneyCentsSchema,
    receivedAmount: moneyCentsSchema,
    condition: z.enum(RECEIPT_CONDITIONS),
    checkedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("ReceiptItem");

export const ReceiptResponse = z
  .object({
    id: z.uuid(),
    receiptNumber: z.string(),
    shipmentId: z.uuid(),
    inventoryDayId: z.uuid(),
    businessDate: z.iso.date(),
    branch: z.object({ id: z.uuid(), name: z.string() }),
    status: z.enum(RECEIPT_STATUSES),
    receivedBy: z.object({ id: z.uuid(), userName: z.string() }).nullable(),
    startedAt: z.iso.datetime().nullable(),
    completedAt: z.iso.datetime().nullable(),
    notes: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    items: z.array(ReceiptItemResponse),
  })
  .openapi("Receipt");

export function toReceiptResponse(receipt: ReceiptDetail) {
  return {
    ...receipt,
    startedAt: receipt.startedAt?.toISOString() ?? null,
    completedAt: receipt.completedAt?.toISOString() ?? null,
    createdAt: receipt.createdAt.toISOString(),
    updatedAt: receipt.updatedAt.toISOString(),
    items: receipt.items.map((item) => ({
      ...item,
      checkedAt: item.checkedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}
