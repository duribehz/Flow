import type { ShipmentDetail, ShipmentStatus } from "../entities/shipment.js";

export interface ShipmentRepo {
  /** Shipments oldest first; only those in `status` when it is given. */
  findAll(status?: ShipmentStatus): Promise<ShipmentDetail[]>;
  findById(id: string): Promise<ShipmentDetail | undefined>;
}
