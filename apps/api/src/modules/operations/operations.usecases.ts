import { AppError } from "@/shared/errors/app-error.js";
import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import { OperationsRepo, type OperationalSeeds } from "./operations.repo.js";

export type OperationalRecordKind =
  | "inventoryDay"
  | "replenishment"
  | "receipt"
  | "incident"
  | "transfer";

const notFound: Record<OperationalRecordKind, AppError> = {
  inventoryDay: new AppError(404, "INVENTORY_DAY_NOT_FOUND", "Inventory day not found"),
  replenishment: new AppError(404, "REPLENISHMENT_NOT_FOUND", "Replenishment request not found"),
  receipt: new AppError(404, "RECEIPT_NOT_FOUND", "Receipt not found"),
  incident: new AppError(404, "INCIDENT_NOT_FOUND", "Incident not found"),
  transfer: new AppError(404, "TRANSFER_NOT_FOUND", "Transfer not found"),
};

/** Deletes one operational record and everything that depends on it. */
export async function deleteOperationalRecordUseCase(
  kind: OperationalRecordKind,
  id: string,
  db: Executor = DB,
) {
  const repo = new OperationsRepo(db);
  const exists = {
    inventoryDay: () => repo.inventoryDayExists(id),
    replenishment: () => repo.replenishmentExists(id),
    receipt: () => repo.receiptExists(id),
    incident: () => repo.incidentExists(id),
    transfer: () => repo.transferExists(id),
  }[kind];
  if (!(await exists())) throw notFound[kind];

  const seeds: OperationalSeeds = {
    inventoryDay: { dayIds: [id] },
    replenishment: { requestIds: [id] },
    receipt: { receiptIds: [id] },
    incident: { incidentIds: [id] },
    transfer: { transferIds: [id] },
  }[kind];
  return repo.deleteRecords(seeds);
}
