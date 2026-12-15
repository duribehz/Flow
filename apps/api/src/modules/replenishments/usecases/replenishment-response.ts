import { z } from "@hono/zod-openapi";

import { moneyCentsSchema, storedQuantitySchema } from "@/shared/contracts.js";
import {
  REPLENISHMENT_STATUSES,
  type DraftReplenishment,
  type ReplenishmentDetail,
  type SubmittedReplenishment,
} from "../entities/replenishment.js";

const Person = z.object({ id: z.uuid(), userName: z.string() });
const Branch = z.object({ id: z.uuid(), name: z.string() });

const ReplenishmentItemResponse = z
  .object({
    id: z.uuid(),
    supply: z.object({ id: z.uuid(), sku: z.string(), name: z.string() }),
    usagePurposeId: z.uuid(),
    usagePurposeName: z.string(),
    supplier: z
      .object({ id: z.uuid(), name: z.string() })
      .nullable()
      .describe("Supplier the line is ordered from."),
    category: z.object({ id: z.uuid(), name: z.string() }),
    unit: z.object({ id: z.uuid(), name: z.string(), symbol: z.string() }),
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

export const ReplenishmentResponse = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    inventoryCountId: z.uuid(),
    status: z.enum(REPLENISHMENT_STATUSES),
    branch: Branch,
    requestedBy: Person,
    submittedAt: z.iso.datetime().nullable(),
    notes: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    items: z.array(ReplenishmentItemResponse),
  })
  .openapi("ReplenishmentDetail");

export const SubmittedReplenishmentResponse = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    branch: Branch,
    status: z.enum(["submitted", "fulfilled"]),
    requestedBy: Person,
    submittedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("SubmittedReplenishment");

export const DraftReplenishmentResponse = z
  .object({
    id: z.uuid(),
    requestNumber: z.string(),
    inventoryCountId: z.uuid(),
    branch: Branch,
    status: z.literal("draft"),
    requestedBy: Person,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("DraftReplenishment");

export function toReplenishmentResponse(request: ReplenishmentDetail) {
  return {
    ...request,
    submittedAt: request.submittedAt?.toISOString() ?? null,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
    items: request.items.map((item) => ({
      ...item,
      lineTotalAdjustedAt: item.lineTotalAdjustedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export function toSubmittedReplenishmentResponse(request: SubmittedReplenishment) {
  return {
    ...request,
    submittedAt: request.submittedAt?.toISOString() ?? null,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}

export function toDraftReplenishmentResponse(request: DraftReplenishment) {
  return {
    ...request,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}
