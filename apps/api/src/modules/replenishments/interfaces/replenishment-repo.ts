import type { Result } from "oxide.ts";

import type { UnitNotAvailableError } from "../../supplies/entities/entry-unit.js";
import type {
  ActiveSupplyNotFoundError,
  ActiveUsagePurposeNotFoundError,
  DraftReplenishment,
  InvalidReplenishmentAmountError,
  ItemsRequirePositiveQuantityError,
  ReplenishmentDetail,
  ReplenishmentItemNotFoundError,
  ReplenishmentNotClosedError,
  ReplenishmentNotDraftError,
  ReplenishmentNotFoundError,
  SubmittedReplenishment,
  SupplierNotAvailableError,
} from "../entities/replenishment.js";

/** A line to add: `requestedQuantity` is in `unitId` (the base unit when none is given). */
export type NewReplenishmentItem = {
  supplyId: string;
  usagePurposeId: string;
  requestedQuantity: number;
  unitId?: string | null;
  supplierId?: string;
};

/** Changes to a line; a new quantity comes in `unitId` (the base unit when none is given). */
export type ReplenishmentItemChanges = {
  requestedQuantity?: number;
  unitId?: string | null;
  usagePurposeId?: string;
  supplierId?: string;
};

export type DraftChangeError = ReplenishmentNotFoundError | ReplenishmentNotDraftError;

export type AddItemError =
  | DraftChangeError
  | ActiveSupplyNotFoundError
  | ActiveUsagePurposeNotFoundError
  | SupplierNotAvailableError
  | UnitNotAvailableError
  | InvalidReplenishmentAmountError;

export type UpdateItemError =
  | DraftChangeError
  | ReplenishmentItemNotFoundError
  | ActiveUsagePurposeNotFoundError
  | SupplierNotAvailableError
  | UnitNotAvailableError
  | InvalidReplenishmentAmountError;

export type AdjustItemTotalError =
  | ReplenishmentNotFoundError
  | ReplenishmentNotClosedError
  | ReplenishmentItemNotFoundError;

export type SubmitError = DraftChangeError | ItemsRequirePositiveQuantityError;

/**
 * Replenishment requests. Each change runs in one transaction that locks the request, checks
 * the rules there, and undoes everything when it answers with an error.
 */
export interface ReplenishmentRepo {
  /** Submitted and fulfilled requests, oldest submission first. */
  findSubmitted(): Promise<SubmittedReplenishment[]>;
  /** Draft requests, oldest first. */
  findDrafts(): Promise<DraftReplenishment[]>;
  findById(id: string): Promise<ReplenishmentDetail | undefined>;
  updateNotes(
    id: string,
    notes: string | null,
  ): Promise<Result<ReplenishmentDetail, DraftChangeError>>;
  addItem(
    id: string,
    item: NewReplenishmentItem,
  ): Promise<Result<ReplenishmentDetail, AddItemError>>;
  updateItem(
    id: string,
    itemId: string,
    changes: ReplenishmentItemChanges,
  ): Promise<Result<ReplenishmentDetail, UpdateItemError>>;
  deleteItem(
    id: string,
    itemId: string,
  ): Promise<Result<ReplenishmentDetail, DraftChangeError | ReplenishmentItemNotFoundError>>;
  /** Corrects a line's subtotal once the request was submitted or fulfilled. */
  adjustItemTotal(
    id: string,
    itemId: string,
    lineTotal: number,
  ): Promise<Result<ReplenishmentDetail, AdjustItemTotalError>>;
  /**
   * Submits a draft. Its receipt is started later, by hand. Answers with the request as it
   * was submitted.
   */
  submit(id: string): Promise<Result<ReplenishmentDetail, SubmitError>>;
}
