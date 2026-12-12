import { Err, Ok, type Result } from "oxide.ts";

import { IncidentNotFoundError } from "../../receipts/entities/incident.js";
import { ReceiptNotFoundError } from "../../receipts/entities/receipt.js";
import { InventoryDayNotFoundError } from "../../inventory/entities/inventory-day.js";
import { ReplenishmentNotFoundError } from "../../replenishments/entities/replenishment.js";
import { TransferNotFoundError } from "../../transfers/entities/transfer.js";
import type { UserRole } from "../../users/entities/user.js";
import {
  checkCanDeleteRecords,
  seedsFor,
  type DeleteRecordsForbiddenError,
  type DeletedOperationalRecords,
  type OperationalRecordKind,
} from "../entities/operational-record.js";
import type { OperationsRepo } from "../interfaces/operations-repo.js";

type RecordNotFoundError =
  | InventoryDayNotFoundError
  | ReplenishmentNotFoundError
  | ReceiptNotFoundError
  | IncidentNotFoundError
  | TransferNotFoundError;

const notFound: Record<OperationalRecordKind, () => RecordNotFoundError> = {
  inventoryDay: () => new InventoryDayNotFoundError(),
  replenishment: () => new ReplenishmentNotFoundError("Replenishment request not found"),
  receipt: () => new ReceiptNotFoundError(),
  incident: () => new IncidentNotFoundError(),
  transfer: () => new TransferNotFoundError(),
};

/** Deletes one operational record and everything that depends on it. */
export async function deleteOperationalRecordUseCase(
  kind: OperationalRecordKind,
  id: string,
  role: UserRole,
  deps: { operationsRepo: OperationsRepo },
): Promise<Result<DeletedOperationalRecords, DeleteRecordsForbiddenError | RecordNotFoundError>> {
  const allowed = checkCanDeleteRecords(role);
  if (allowed.isErr()) return allowed;
  if (!(await deps.operationsRepo.recordExists(kind, id))) return Err(notFound[kind]());
  return Ok(await deps.operationsRepo.deleteRecords(seedsFor(kind, id)));
}
