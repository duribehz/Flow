import { Err, Ok, type Result } from "oxide.ts";

import type { ShipmentDetail } from "../entities/shipment.js";
import type { ShipmentRepo } from "../interfaces/shipment-repo.js";

export class ShipmentNotFoundError extends Error {
  readonly code = "SHIPMENT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Shipment not found");
  }
}

export async function getShipmentUseCase(
  shipmentId: string,
  deps: { shipmentRepo: ShipmentRepo },
): Promise<Result<ShipmentDetail, ShipmentNotFoundError>> {
  const shipment = await deps.shipmentRepo.findById(shipmentId);
  return shipment ? Ok(shipment) : Err(new ShipmentNotFoundError());
}
