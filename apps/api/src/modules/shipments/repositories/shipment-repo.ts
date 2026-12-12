import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Executor } from "@/infrastructure/database/client.js";
import { branches } from "../../branches/schema/branches.js";
import { replenishmentRequestItems } from "../../replenishments/schema/replenishments.js";
import { supplies } from "../../supplies/schema/supplies.js";
import { usagePurposes } from "../../usage-purposes/schema/usage-purposes.js";
import { users } from "../../users/schema/users.js";
import type { ShipmentDetail, ShipmentStatus } from "../entities/shipment.js";
import type { ShipmentRepo } from "../interfaces/shipment-repo.js";
import { shipmentItems, shipments } from "../schema/shipments.js";

const dispatchers = alias(users, "dispatchers");

export class DrizzleShipmentRepo implements ShipmentRepo {
  constructor(private readonly conn: Executor) {}

  async findAll(status?: ShipmentStatus) {
    const rows = await this.conn
      .select({ id: shipments.id })
      .from(shipments)
      .where(status ? eq(shipments.status, status) : undefined)
      .orderBy(asc(shipments.createdAt));
    const details = await Promise.all(rows.map((row) => this.findById(row.id)));
    return details.filter((item) => item !== undefined);
  }

  async findById(
    shipmentId: string,
    conn: Executor = this.conn,
  ): Promise<ShipmentDetail | undefined> {
    const [shipment] = await conn
      .select({
        id: shipments.id,
        shipmentNumber: shipments.shipmentNumber,
        branch: { id: branches.id, name: branches.name },
        replenishmentRequestId: shipments.replenishmentRequestId,
        status: shipments.status,
        preparedBy: { id: users.id, userName: users.userName },
        dispatchedBy: { id: dispatchers.id, userName: dispatchers.userName },
        preparedAt: shipments.preparedAt,
        dispatchedAt: shipments.dispatchedAt,
        notes: shipments.notes,
        createdAt: shipments.createdAt,
        updatedAt: shipments.updatedAt,
      })
      .from(shipments)
      .innerJoin(branches, eq(shipments.branchId, branches.id))
      .innerJoin(users, eq(shipments.preparedBy, users.id))
      .leftJoin(dispatchers, eq(shipments.dispatchedBy, dispatchers.id))
      .where(eq(shipments.id, shipmentId));

    if (!shipment) return undefined;
    const items = await conn
      .select({
        id: shipmentItems.id,
        replenishmentRequestItemId: shipmentItems.replenishmentRequestItemId,
        supply: { id: supplies.id, sku: supplies.sku, name: supplies.name },
        usagePurposeId: replenishmentRequestItems.usagePurposeId,
        usagePurposeName: usagePurposes.name,
        plannedQuantity: shipmentItems.plannedQuantity,
        shippedQuantity: shipmentItems.shippedQuantity,
        createdAt: shipmentItems.createdAt,
      })
      .from(shipmentItems)
      .innerJoin(supplies, eq(shipmentItems.supplyId, supplies.id))
      .innerJoin(
        replenishmentRequestItems,
        eq(shipmentItems.replenishmentRequestItemId, replenishmentRequestItems.id),
      )
      .innerJoin(usagePurposes, eq(replenishmentRequestItems.usagePurposeId, usagePurposes.id))
      .where(eq(shipmentItems.shipmentId, shipmentId))
      .orderBy(asc(supplies.name), asc(shipmentItems.createdAt));
    return { ...shipment, items };
  }
}
