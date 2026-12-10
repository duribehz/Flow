import { z } from "@hono/zod-openapi";
import { moneyCentsSchema, storedQuantitySchema } from "@/shared/domain/quantities.js";

const userDto = z.object({
  id: z.uuid(),
  userName: z.string(),
});

const replenishmentItemDto = z
  .object({
    id: z.uuid(),
    supply: z.object({
      id: z.uuid(),
      sku: z.string(),
      name: z.string(),
    }),
    usagePurposeId: z.uuid(),
    usagePurposeName: z.string(),
    supplier: z
      .object({ id: z.uuid(), name: z.string() })
      .nullable()
      .describe("Supplier the line is ordered from."),
    category: z.object({
      id: z.uuid(),
      name: z.string(),
    }),
    unit: z.object({
      id: z.uuid(),
      name: z.string(),
      symbol: z.string(),
    }),
    existenceQuantity: storedQuantitySchema.nullable(),
    suggestedQuantity: storedQuantitySchema.nullable(),
    requestedQuantity: storedQuantitySchema,
    fulfilledQuantity: storedQuantitySchema,
    entryUnitId: z
      .uuid()
      .nullable()
      .describe("Unit the quantity was captured in; null means the article's base unit."),
    entryUnitBaseQuantity: storedQuantitySchema
      .nullable()
      .describe("What one entry unit equalled in the base unit when captured, in thousandths."),
    unitCost: moneyCentsSchema,
    lineTotal: moneyCentsSchema,
    lineTotalAdjustedAt: z.iso
      .datetime()
      .nullable()
      .describe("When the subtotal was corrected by hand; null while it is the calculated one."),
    createdAt: z.iso.datetime(),
  })
  .openapi("ReplenishmentItem");

export const replenishmentDto = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    inventoryCountId: z.uuid(),
    status: z.enum(["draft", "submitted", "rejected", "fulfilled", "cancelled"]),
    branch: z.object({
      id: z.uuid(),
      name: z.string(),
    }),
    requestedBy: userDto,
    submittedAt: z.iso.datetime().nullable(),
    notes: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    items: z.array(replenishmentItemDto),
  })
  .openapi("ReplenishmentDetail");

export const replenishmentIdParamsDto = z.object({
  replenishmentId: z.uuid().openapi({ param: { name: "replenishmentId", in: "path" } }),
});

export const replenishmentItemParamsDto = replenishmentIdParamsDto.extend({
  itemId: z.uuid().openapi({ param: { name: "itemId", in: "path" } }),
});

export const updateReplenishmentNotesDto = z
  .object({ notes: z.string().trim().min(1).max(2000).nullable() })
  .openapi("UpdateReplenishmentNotes");

export const addReplenishmentItemDto = z
  .object({
    supplyId: z.uuid(),
    usagePurposeId: z.uuid(),
    supplierId: z
      .uuid()
      .optional()
      .describe("Supplier to order from; must be one of the article's suppliers."),
    requestedQuantity: storedQuantitySchema,
    unitId: z
      .uuid()
      .nullable()
      .optional()
      .describe(
        "Unit requestedQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
      ),
  })
  .openapi("AddReplenishmentItem");

export const updateReplenishmentItemDto = z
  .object({
    usagePurposeId: z.uuid().optional(),
    supplierId: z
      .uuid()
      .optional()
      .describe("Supplier to order from; must be one of the article's suppliers."),
    requestedQuantity: storedQuantitySchema.optional(),
    unitId: z
      .uuid()
      .nullable()
      .optional()
      .describe(
        "Unit requestedQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
      ),
  })
  .refine((value) => value.unitId === undefined || value.requestedQuantity !== undefined, {
    message: "A unit can only be given together with requestedQuantity",
  })
  .refine(
    (value) =>
      value.usagePurposeId !== undefined ||
      value.requestedQuantity !== undefined ||
      value.supplierId !== undefined,
    {
      message: "At least one field is required",
    },
  )
  .openapi("UpdateReplenishmentItem");

export const adjustReplenishmentItemTotalDto = z
  .object({
    lineTotal: moneyCentsSchema.describe("Corrected subtotal of the line, in cents."),
  })
  .openapi("AdjustReplenishmentItemTotal");

export const submitReplenishmentDto = z
  .object({ businessDate: z.iso.date() })
  .openapi("SubmitReplenishment");

export const submittedReplenishmentDto = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    branch: z.object({
      id: z.uuid(),
      name: z.string(),
    }),
    status: z.literal("submitted"),
    requestedBy: z.object({
      id: z.uuid(),
      userName: z.string(),
    }),
    submittedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("SubmittedReplenishment");

export const draftReplenishmentDto = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    inventoryCountId: z.uuid(),
    branch: z.object({ id: z.uuid(), name: z.string() }),
    status: z.literal("draft"),
    requestedBy: userDto,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("DraftReplenishment");
