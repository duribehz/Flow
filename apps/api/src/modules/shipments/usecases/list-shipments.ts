import { z } from "@hono/zod-openapi";

import { SHIPMENT_STATUSES, type ShipmentDetail } from "../entities/shipment.js";
import type { ShipmentRepo } from "../interfaces/shipment-repo.js";

export const ListShipmentsQuery = z.object({ status: z.enum(SHIPMENT_STATUSES).optional() });

export type ListShipmentsQuery = z.infer<typeof ListShipmentsQuery>;

export function listShipmentsUseCase(
  query: ListShipmentsQuery,
  deps: { shipmentRepo: ShipmentRepo },
): Promise<ShipmentDetail[]> {
  return deps.shipmentRepo.findAll(query.status);
}
