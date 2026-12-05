import { eq, inArray, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import {
  inventoryCounts,
  inventoryDays,
  inventoryMovements,
} from "../inventory/inventory.schema.js";
import { incidents, receipts } from "../receipts/receipts.schema.js";
import { replenishmentRequests } from "../replenishments/replenishments.schema.js";
import { shipments } from "../shipments/shipments.schema.js";
import { branchTransfers } from "../transfers/transfers.schema.js";

/** Records to delete, plus optional extra conditions that select more of each kind. */
export type OperationalSeeds = {
  dayIds?: string[];
  countIds?: string[];
  requestIds?: string[];
  shipmentIds?: string[];
  receiptIds?: string[];
  incidentIds?: string[];
  transferIds?: string[];
  /** Also include rows created or touched by this user. */
  userId?: string;
};

export type DeletedOperationalRecords = {
  days: number;
  counts: number;
  requests: number;
  shipments: number;
  receipts: number;
  incidents: number;
  transfers: number;
};

const anyOf = (column: AnyColumn, ids: string[] | undefined): SQL =>
  ids && ids.length > 0 ? inArray(column, ids) : sql`false`;

const idsOf = (rows: Array<{ id: string }>) => rows.map((row) => row.id);

export class OperationsRepo {
  constructor(private readonly conn: Executor) {}

  async inventoryDayExists(dayId: string) {
    const [row] = await this.conn
      .select({ id: inventoryDays.id })
      .from(inventoryDays)
      .where(eq(inventoryDays.id, dayId));
    return Boolean(row);
  }

  async replenishmentExists(requestId: string) {
    const [row] = await this.conn
      .select({ id: replenishmentRequests.id })
      .from(replenishmentRequests)
      .where(eq(replenishmentRequests.id, requestId));
    return Boolean(row);
  }

  async receiptExists(receiptId: string) {
    const [row] = await this.conn
      .select({ id: receipts.id })
      .from(receipts)
      .where(eq(receipts.id, receiptId));
    return Boolean(row);
  }

  async incidentExists(incidentId: string) {
    const [row] = await this.conn
      .select({ id: incidents.id })
      .from(incidents)
      .where(eq(incidents.id, incidentId));
    return Boolean(row);
  }

  async transferExists(transferId: string) {
    const [row] = await this.conn
      .select({ id: branchTransfers.id })
      .from(branchTransfers)
      .where(eq(branchTransfers.id, transferId));
    return Boolean(row);
  }

  /**
   * Deletes the seed records and everything that depends on them, in one transaction:
   * day → counts, receipts and transfers accepted that day; count → orders; order → shipments;
   * shipment → receipts; receipt → incidents and its stock movements; transfer → its stock movements.
   * Item tables go with their parent through ON DELETE CASCADE.
   */
  deleteRecords(seeds: OperationalSeeds) {
    return this.runInTransaction(async (tx): Promise<DeletedOperationalRecords> => {
      const { userId } = seeds;
      const by = (...columns: AnyColumn[]): SQL =>
        userId ? or(...columns.map((column) => eq(column, userId)))! : sql`false`;

      const dayIds = idsOf(
        await tx
          .select({ id: inventoryDays.id })
          .from(inventoryDays)
          .where(
            or(
              anyOf(inventoryDays.id, seeds.dayIds),
              by(inventoryDays.openedBy, inventoryDays.closedBy),
            ),
          ),
      );
      const countIds = idsOf(
        await tx
          .select({ id: inventoryCounts.id })
          .from(inventoryCounts)
          .where(
            or(
              anyOf(inventoryCounts.id, seeds.countIds),
              anyOf(inventoryCounts.inventoryDayId, dayIds),
              by(
                inventoryCounts.createdBy,
                inventoryCounts.submittedBy,
                inventoryCounts.reviewedBy,
              ),
            ),
          ),
      );
      const requestIds = idsOf(
        await tx
          .select({ id: replenishmentRequests.id })
          .from(replenishmentRequests)
          .where(
            or(
              anyOf(replenishmentRequests.id, seeds.requestIds),
              anyOf(replenishmentRequests.inventoryCountId, countIds),
              by(replenishmentRequests.requestedBy),
            ),
          ),
      );
      const shipmentIds = idsOf(
        await tx
          .select({ id: shipments.id })
          .from(shipments)
          .where(
            or(
              anyOf(shipments.id, seeds.shipmentIds),
              anyOf(shipments.replenishmentRequestId, requestIds),
              by(shipments.preparedBy, shipments.dispatchedBy),
            ),
          ),
      );
      const receiptIds = idsOf(
        await tx
          .select({ id: receipts.id })
          .from(receipts)
          .where(
            or(
              anyOf(receipts.id, seeds.receiptIds),
              anyOf(receipts.shipmentId, shipmentIds),
              anyOf(receipts.inventoryDayId, dayIds),
              by(receipts.receivedBy),
            ),
          ),
      );
      const transferIds = idsOf(
        await tx
          .select({ id: branchTransfers.id })
          .from(branchTransfers)
          .where(
            or(
              anyOf(branchTransfers.id, seeds.transferIds),
              anyOf(branchTransfers.acceptedInventoryDayId, dayIds),
              by(branchTransfers.sentBy, branchTransfers.acceptedBy, branchTransfers.cancelledBy),
            ),
          ),
      );

      // Children first, so no foreign key is left pointing at a deleted row.
      const deletedIncidents = await tx
        .delete(incidents)
        .where(
          or(
            anyOf(incidents.id, seeds.incidentIds),
            anyOf(incidents.receiptId, receiptIds),
            by(incidents.reportedBy, incidents.assignedTo, incidents.resolvedBy),
          ),
        )
        .returning({ id: incidents.id });
      await tx
        .delete(inventoryMovements)
        .where(anyOf(inventoryMovements.referenceId, [...receiptIds, ...transferIds]));
      await tx.delete(receipts).where(anyOf(receipts.id, receiptIds));
      await tx.delete(branchTransfers).where(anyOf(branchTransfers.id, transferIds));
      await tx.delete(shipments).where(anyOf(shipments.id, shipmentIds));
      await tx.delete(replenishmentRequests).where(anyOf(replenishmentRequests.id, requestIds));
      await tx.delete(inventoryCounts).where(anyOf(inventoryCounts.id, countIds));
      await tx.delete(inventoryDays).where(anyOf(inventoryDays.id, dayIds));

      return {
        days: dayIds.length,
        counts: countIds.length,
        requests: requestIds.length,
        shipments: shipmentIds.length,
        receipts: receiptIds.length,
        incidents: deletedIncidents.length,
        transfers: transferIds.length,
      };
    });
  }

  private runInTransaction<T>(callback: (conn: Executor) => Promise<T>) {
    if ("transaction" in this.conn) return this.conn.transaction(callback);
    return callback(this.conn);
  }
}
