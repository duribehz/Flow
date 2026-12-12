import { eq, inArray, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { inTransaction } from "@/infrastructure/database/transaction.js";
import {
  inventoryCounts,
  inventoryDays,
  inventoryMovements,
} from "../../inventory/schema/inventory.js";
import { incidents, receipts } from "../../receipts/schema/receipts.js";
import { replenishmentRequests } from "../../replenishments/schema/replenishments.js";
import { shipments } from "../../shipments/schema/shipments.js";
import { branchTransfers } from "../../transfers/schema/transfers.js";
import type {
  DeletedOperationalRecords,
  OperationalRecordKind,
  OperationalSeeds,
} from "../entities/operational-record.js";
import type { OperationsRepo } from "../interfaces/operations-repo.js";

const anyOf = (column: AnyColumn, ids: string[] | undefined): SQL =>
  ids && ids.length > 0 ? inArray(column, ids) : sql`false`;

const idsOf = (rows: Array<{ id: string }>) => rows.map((row) => row.id);

export class DrizzleOperationsRepo implements OperationsRepo {
  constructor(private readonly conn: Executor) {}

  async recordExists(kind: OperationalRecordKind, id: string) {
    const table = {
      inventoryDay: inventoryDays,
      replenishment: replenishmentRequests,
      receipt: receipts,
      incident: incidents,
      transfer: branchTransfers,
    }[kind];
    const [row] = await this.conn.select({ id: table.id }).from(table).where(eq(table.id, id));
    return row !== undefined;
  }

  /**
   * Deletes the seed records and everything that depends on them, in one transaction:
   * day → counts, receipts and transfers accepted that day; count → orders; order → shipments;
   * shipment → receipts; receipt → incidents and its stock movements; transfer → its stock movements.
   * Item tables go with their parent through ON DELETE CASCADE.
   */
  deleteRecords(seeds: OperationalSeeds) {
    return inTransaction(this.conn, async (tx): Promise<DeletedOperationalRecords> => {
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
}
