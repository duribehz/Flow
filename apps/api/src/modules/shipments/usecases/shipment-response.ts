import { z } from "@hono/zod-openapi";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import { SHIPMENT_STATUSES, type ShipmentDetail } from "../entities/shipment.js";

export const ShipmentItemResponse = z
  .object({
    id: z.uuid(),
    replenishmentRequestItemId: z.uuid(),
    supply: z.object({ id: z.uuid(), sku: z.string(), name: z.string() }),
    usagePurposeId: z.uuid(),
    usagePurposeName: z.string(),
    plannedQuantity: storedQuantitySchema.refine((value) => value > 0),
    shippedQuantity: storedQuantitySchema,
    createdAt: z.iso.datetime(),
  })
  .openapi("ShipmentItem");

export const ShipmentResponse = z
  .object({
    id: z.uuid(),
    shipmentNumber: z.string(),
    branch: z.object({ id: z.uuid(), name: z.string() }),
    replenishmentRequestId: z.uuid(),
    status: z.enum(SHIPMENT_STATUSES),
    preparedBy: z.object({ id: z.uuid(), userName: z.string() }),
    dispatchedBy: z.object({ id: z.uuid(), userName: z.string() }).nullable(),
    preparedAt: z.iso.datetime(),
    dispatchedAt: z.iso.datetime().nullable(),
    notes: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    items: z.array(ShipmentItemResponse),
  })
  .openapi("Shipment");

export function toShipmentResponse(shipment: ShipmentDetail) {
  return {
    ...shipment,
    preparedAt: shipment.preparedAt.toISOString(),
    dispatchedAt: shipment.dispatchedAt?.toISOString() ?? null,
    createdAt: shipment.createdAt.toISOString(),
    updatedAt: shipment.updatedAt.toISOString(),
    items: shipment.items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
  };
}
