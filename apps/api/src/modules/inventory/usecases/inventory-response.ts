import { z } from "@hono/zod-openapi";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import {
  INVENTORY_COUNT_STATUSES,
  type InventoryCount,
  type InventoryCountDetail,
} from "../entities/inventory-count.js";
import { INVENTORY_DAY_STATUSES, type InventoryDay } from "../entities/inventory-day.js";

export const InventoryDayResponse = z
  .object({
    id: z.uuid(),
    branchId: z.uuid(),
    businessDate: z.iso.date(),
    status: z.enum(INVENTORY_DAY_STATUSES),
    openedBy: z.uuid(),
    closedBy: z.uuid().nullable(),
    openedAt: z.iso.datetime(),
    closedAt: z.iso.datetime().nullable(),
    notes: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("InventoryDay");

const InventoryCountItemResponse = z
  .object({
    id: z.uuid(),
    inventoryCountId: z.uuid(),
    supplyId: z.uuid(),
    counted: z.boolean(),
    openingQuantity: storedQuantitySchema.nullable(),
    receivedQuantity: storedQuantitySchema.nullable(),
    closingQuantity: storedQuantitySchema.nullable(),
    entryUnitId: z
      .uuid()
      .nullable()
      .describe("Unit the quantity was captured in; null means the article's base unit."),
    entryUnitBaseQuantity: storedQuantitySchema
      .nullable()
      .describe("What one entry unit equalled in the base unit when captured, in thousandths."),
    lastCountedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("InventoryCountItem");

export const InventoryCountResponse = z
  .object({
    id: z.uuid(),
    inventoryDayId: z.uuid(),
    branchId: z.uuid(),
    status: z.enum(INVENTORY_COUNT_STATUSES),
    notes: z.string().nullable(),
    createdBy: z.uuid(),
    submittedBy: z.uuid().nullable(),
    reviewedBy: z.uuid().nullable(),
    submittedAt: z.iso.datetime().nullable(),
    reviewedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("InventoryCount");

export const InventoryCountDetailResponse = InventoryCountResponse.extend({
  items: z.array(InventoryCountItemResponse),
  requestedSupplyIds: z
    .array(z.uuid())
    .describe("Articles the branch noted it needs, in the order they were added."),
}).openapi("InventoryCountDetail");

export const InventorySupplyResponse = z
  .object({
    id: z.uuid(),
    sku: z.string(),
    name: z.string(),
    active: z.boolean(),
    category: z.object({ name: z.string() }),
    unit: z.object({ symbol: z.string() }),
  })
  .openapi("InventorySupply");

export const LastReportResponse = z
  .object({
    supplyId: z.uuid(),
    closingQuantity: z.number().int().nullable(),
    businessDate: z.string(),
    reportedAt: z.iso.datetime().nullable(),
    movementsSince: z.number().int(),
    currentQuantity: z.number().int().nullable(),
  })
  .openapi("InventoryLastReport");

export function toInventoryDayResponse(day: InventoryDay) {
  return {
    ...day,
    openedAt: day.openedAt.toISOString(),
    closedAt: day.closedAt?.toISOString() ?? null,
    createdAt: day.createdAt.toISOString(),
  };
}

export function toInventoryCountResponse(count: InventoryCount) {
  return {
    ...count,
    submittedAt: count.submittedAt?.toISOString() ?? null,
    reviewedAt: count.reviewedAt?.toISOString() ?? null,
    createdAt: count.createdAt.toISOString(),
  };
}

export function toInventoryCountDetailResponse(count: InventoryCountDetail) {
  return {
    ...toInventoryCountResponse(count),
    requestedSupplyIds: count.requestedSupplyIds,
    items: count.items.map((item) => ({
      ...item,
      lastCountedAt: item.lastCountedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}
