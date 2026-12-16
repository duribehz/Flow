import type { Result } from "oxide.ts";

import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import type { InventoryDayClosedError } from "../../inventory/entities/inventory-day.js";
import type { UnitNotAvailableError } from "../../supplies/entities/entry-unit.js";
import type {
  AssigneeNotFoundError,
  AssigneeOtherBranchError,
  Incident,
  IncidentChanges,
  IncidentNotFoundError,
  IncidentResolutionRequiredError,
  IncidentStatus,
  IncidentType,
} from "../entities/incident.js";
import type {
  InvalidReceiptAmountError,
  ReceiptAlreadyExistsError,
  ReceiptCondition,
  ReceiptDetail,
  ReceiptHasNoItemsError,
  ReceiptItemNotFoundError,
  ReceiptItemsNotReviewedError,
  ReceiptNotFoundError,
  ReceiptNotInProgressError,
  ReceiptStatus,
  ReceivableOrder,
  ReplenishmentNotFoundError,
  ReplenishmentNotSubmittedError,
} from "../entities/receipt.js";

export type ReceiptFilters = { status?: ReceiptStatus; branchId?: string };

/** The day an order is received on, and notes about it. */
export type NewReceipt = { businessDate: string; notes?: string | null };

/** What was received of an item, in `unitId` (the base unit when none is given). */
export type ReceiptItemCheck = {
  receivedQuantity: number;
  unitId?: string | null;
  condition: ReceiptCondition;
};

export type IncidentFilters = { receiptId?: string; status?: IncidentStatus; branchId?: string };

export type NewIncident = {
  receiptId: string;
  receiptItemId: string;
  type: IncidentType;
  description: string;
};

export type CreateReceiptError =
  | ReplenishmentNotFoundError
  | BranchForbiddenError
  | ReplenishmentNotSubmittedError
  | ReceiptAlreadyExistsError
  | InventoryDayClosedError
  | InvalidReceiptAmountError;

export type ChangeReceiptError = ReceiptNotFoundError | ReceiptNotInProgressError;

export type CheckReceiptItemError =
  | ChangeReceiptError
  | ReceiptItemNotFoundError
  | UnitNotAvailableError
  | InvalidReceiptAmountError;

export type CompleteReceiptError =
  | ChangeReceiptError
  | InventoryDayClosedError
  | ReceiptHasNoItemsError
  | ReceiptItemsNotReviewedError;

export type CreateIncidentError =
  | ReceiptNotFoundError
  | ReceiptNotInProgressError
  | ReceiptItemNotFoundError;

export type UpdateIncidentError =
  | IncidentNotFoundError
  | AssigneeNotFoundError
  | AssigneeOtherBranchError
  | IncidentResolutionRequiredError;

/**
 * Receipts and their incidents. Each change runs in one transaction that locks what it
 * changes, checks the rules there, and undoes everything when it answers with an error.
 */
export interface ReceiptRepo {
  /** Receipts oldest first. */
  findAll(filters: ReceiptFilters): Promise<ReceiptDetail[]>;
  findById(id: string): Promise<ReceiptDetail | undefined>;
  /** Submitted orders without a receipt yet, oldest first. */
  findReceivable(filters: { branchId?: string }): Promise<ReceivableOrder[]>;
  /**
   * Starts receiving a submitted order on a date of its branch (it never opens an inventory day),
   * expecting everything that was ordered. `viewer`, when given, must have access to the branch.
   */
  createFromRequest(
    requestId: string,
    actorId: string,
    receipt: NewReceipt,
    viewer?: BranchViewer,
  ): Promise<Result<ReceiptDetail, CreateReceiptError>>;
  updateNotes(id: string, notes: string | null): Promise<Result<ReceiptDetail, ChangeReceiptError>>;
  checkItem(
    id: string,
    itemId: string,
    check: ReceiptItemCheck,
  ): Promise<Result<ReceiptDetail, CheckReceiptItemError>>;
  /**
   * Completes the receipt: posts what arrived in good condition to inventory, records it as
   * fulfilled on the request and fulfils the request.
   */
  complete(id: string): Promise<Result<ReceiptDetail, CompleteReceiptError>>;

  /** Incidents oldest first. */
  findIncidents(filters: IncidentFilters): Promise<Incident[]>;
  findIncident(id: string): Promise<Incident | undefined>;
  createIncident(
    reportedBy: string,
    incident: NewIncident,
  ): Promise<Result<Incident, CreateIncidentError>>;
  updateIncident(
    id: string,
    actorId: string,
    changes: IncidentChanges,
    viewer: BranchViewer,
  ): Promise<Result<Incident, UpdateIncidentError>>;
}
