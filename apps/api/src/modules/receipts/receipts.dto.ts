import { z } from "@hono/zod-openapi";
import { moneyCentsSchema, storedQuantitySchema } from "@/shared/domain/quantities.js";

export const receiptStatusValues = ["pending", "in_progress", "completed", "cancelled"] as const;
// Condition uses the same catalog as incident types, plus "good" (no incident).
export const receiptConditionValues = [
  "good",
  "missing",
  "damaged",
  "excess",
  "expired",
  "incorrect",
  "other",
] as const;

export const receiptIdParamsDTO = z.object({
  receiptId: z.uuid().openapi({ param: { name: "receiptId", in: "path" } }),
});

export const receiptItemParamsDTO = receiptIdParamsDTO.extend({
  itemId: z.uuid().openapi({ param: { name: "itemId", in: "path" } }),
});

export const createReceiptDTO = z
  .object({
    businessDate: z.iso.date(),
    notes: z.string().trim().min(1).max(2000).nullable().optional(),
  })
  .openapi("CreateReceipt");

export const updateReceiptNotesDTO = z
  .object({ notes: z.string().trim().min(1).max(2000).nullable() })
  .openapi("UpdateReceiptNotes");

export const updateReceiptItemDTO = z
  .object({
    receivedQuantity: storedQuantitySchema,
    unitId: z
      .uuid()
      .nullable()
      .optional()
      .describe(
        "Unit receivedQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
      ),
    condition: z.enum(receiptConditionValues),
  })
  .openapi("UpdateReceiptItem");

export const receiptItemDTO = z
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
    condition: z.enum(receiptConditionValues),
    checkedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("ReceiptItem");

export const receiptDTO = z
  .object({
    id: z.uuid(),
    receiptNumber: z.string(),
    shipmentId: z.uuid(),
    inventoryDayId: z.uuid(),
    businessDate: z.iso.date(),
    branch: z.object({ id: z.uuid(), name: z.string() }),
    status: z.enum(receiptStatusValues),
    receivedBy: z.object({ id: z.uuid(), userName: z.string() }).nullable(),
    startedAt: z.iso.datetime().nullable(),
    completedAt: z.iso.datetime().nullable(),
    notes: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    items: z.array(receiptItemDTO),
  })
  .openapi("Receipt");

export const receiptListQueryDTO = z.object({
  status: z.enum(receiptStatusValues).optional(),
  branchId: z.uuid().optional(),
});

export type CreateReceiptInput = z.infer<typeof createReceiptDTO>;
export type UpdateReceiptItemInput = z.infer<typeof updateReceiptItemDTO>;
