import type {
  DeletedOperationalRecords,
  OperationalRecordKind,
  OperationalSeeds,
} from "../entities/operational-record.js";

export interface OperationsRepo {
  recordExists(kind: OperationalRecordKind, id: string): Promise<boolean>;
  /**
   * Deletes the seed records and everything that depends on them, in one transaction:
   * day → counts, receipts and transfers accepted that day; count → orders; order → shipments;
   * shipment → receipts; receipt → incidents and its stock movements; transfer → its stock
   * movements.
   */
  deleteRecords(seeds: OperationalSeeds): Promise<DeletedOperationalRecords>;
}
