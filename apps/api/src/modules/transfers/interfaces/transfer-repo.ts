import type { Result } from "oxide.ts";

import type { BranchViewer } from "../../branches/entities/branch.js";
import type {
  InventoryCountInProgressError,
  InventoryDayClosedError,
} from "../../inventory/entities/inventory-day.js";
import type {
  BranchesMustDifferError,
  SourceBranchRequiredError,
  SupplyNotAvailableError,
  Transfer,
  TransferBranchNotFoundError,
  TransferDirection,
  TransferForbiddenError,
  TransferNotFoundError,
  TransferNotPendingAcceptanceError,
  TransferNotPendingError,
  TransferStatus,
} from "../entities/transfer.js";

/** `branchId` narrows to transfers that branch sent, received, or either (no direction). */
export type TransferFilters = {
  direction?: TransferDirection;
  status?: TransferStatus;
  branchId?: string;
};

export type NewTransfer = {
  fromBranchId?: string;
  toBranchId: string;
  businessDate: string;
  items: { supplyId: string; quantity: number }[];
};

export type SendError =
  | SourceBranchRequiredError
  | BranchesMustDifferError
  | TransferBranchNotFoundError
  | InventoryDayClosedError
  | InventoryCountInProgressError
  | SupplyNotAvailableError;

export type AcceptError =
  | TransferNotFoundError
  | TransferForbiddenError
  | TransferNotPendingAcceptanceError
  | InventoryDayClosedError
  | InventoryCountInProgressError;

export type CancelError = TransferNotFoundError | TransferForbiddenError | TransferNotPendingError;

/**
 * Transfers between branches and the inventory movements they make. Each change runs in one
 * transaction that locks what it changes and checks the rules there.
 */
export interface TransferRepo {
  /** Every branch, by name, for choosing a destination. */
  findBranchOptions(): Promise<{ id: string; name: string }[]>;
  /** Transfers, last sent first. */
  findAll(filters: TransferFilters): Promise<Transfer[]>;
  findById(id: string): Promise<Transfer | undefined>;
  /** Sends a transfer as `senderId`, from the branch `viewer` may send from. */
  send(
    senderId: string,
    transfer: NewTransfer,
    viewer: BranchViewer,
  ): Promise<Result<Transfer, SendError>>;
  /** Accepts a transfer into the destination's inventory day for `businessDate`. */
  accept(
    id: string,
    actorId: string,
    businessDate: string,
    viewer: BranchViewer,
  ): Promise<Result<Transfer, AcceptError>>;
  /** Cancels a pending transfer and gives its stock back to the source branch. */
  cancel(id: string, actorId: string, viewer: BranchViewer): Promise<Result<Transfer, CancelError>>;
}
