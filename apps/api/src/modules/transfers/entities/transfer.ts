import { Err, Ok, type Result } from "oxide.ts";

import { seesAllBranches, type BranchViewer } from "../../branches/entities/branch.js";

export const TRANSFER_STATUSES = ["pending", "accepted", "cancelled"] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const TRANSFER_DIRECTIONS = ["sent", "received"] as const;
export type TransferDirection = (typeof TRANSFER_DIRECTIONS)[number];

/**
 * Stock one branch sends another. Sending takes it out of the source branch's inventory;
 * accepting puts it into the destination's; cancelling a pending one gives it back.
 */
export type Transfer = {
  id: string;
  transferNumber: string;
  fromBranch: { id: string; name: string };
  toBranch: { id: string; name: string };
  sentBusinessDate: string;
  status: TransferStatus;
  sentBy: { id: string; userName: string };
  acceptedBy: { id: string; userName: string } | null;
  acceptedInventoryDayId: string | null;
  sentAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
  items: TransferItem[];
};

export type TransferItem = {
  id: string;
  supply: { id: string; sku: string; name: string; unit: { symbol: string } };
  quantity: number;
};

// Rules:
// - a manager sends from their own branch, accepts only into it and cancels only from it;
// - a transfer goes to a different branch, before the source counts or closes the day;
// - it is accepted before the destination counts or closes the day of acceptance;
// - only pending transfers are accepted or cancelled.

export class TransferNotFoundError extends Error {
  readonly code = "TRANSFER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Transfer not found");
  }
}

/** A manager asked for a transfer between other branches: it is hidden as not found. */
export class TransferOutOfBranchError extends Error {
  readonly code = "BRANCH_ACCESS_DENIED";
  readonly kind = "not_found";
  constructor() {
    super("Transfer not found");
  }
}

export class TransferForbiddenError extends Error {
  readonly code = "BRANCH_ACCESS_DENIED";
  readonly kind = "forbidden";
  constructor(action: "accept" | "cancel") {
    super(`This user cannot ${action} this transfer`);
  }
}

export class SourceBranchRequiredError extends Error {
  readonly code = "TRANSFER_SOURCE_BRANCH_REQUIRED";
  readonly kind = "invalid";
  constructor() {
    super("Select a source branch");
  }
}

export class BranchesMustDifferError extends Error {
  readonly code = "TRANSFER_BRANCHES_MUST_DIFFER";
  readonly kind = "invalid";
  constructor() {
    super("Choose a different destination branch");
  }
}

export class TransferBranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Source or destination branch not found");
  }
}

export class SupplyNotAvailableError extends Error {
  readonly code = "SUPPLY_NOT_AVAILABLE";
  readonly kind = "not_found";
  constructor() {
    super("One or more articles are unavailable");
  }
}

export class TransferNotPendingAcceptanceError extends Error {
  readonly code = "TRANSFER_ALREADY_ACCEPTED";
  readonly kind = "conflict";
  constructor() {
    super("Transfer is not pending acceptance");
  }
}

export class TransferNotPendingError extends Error {
  readonly code = "TRANSFER_NOT_PENDING";
  readonly kind = "conflict";
  constructor() {
    super("Only pending transfers can be cancelled");
  }
}

/** The branch a transfer leaves from: a manager's own, or the one chosen. */
export function sourceBranchFor(
  viewer: BranchViewer,
  chosenBranchId: string | undefined,
  toBranchId: string,
): Result<string, SourceBranchRequiredError | BranchesMustDifferError> {
  const fromBranchId = seesAllBranches(viewer) ? chosenBranchId : (viewer.branchId ?? undefined);
  if (!fromBranchId) return Err(new SourceBranchRequiredError());
  if (fromBranchId === toBranchId) return Err(new BranchesMustDifferError());
  return Ok(fromBranchId);
}

/** A manager only sees transfers their branch sent or received. */
export function checkVisible(
  viewer: BranchViewer,
  transfer: { fromBranch: { id: string }; toBranch: { id: string } },
): Result<void, TransferOutOfBranchError> {
  const visible =
    seesAllBranches(viewer) ||
    transfer.fromBranch.id === viewer.branchId ||
    transfer.toBranch.id === viewer.branchId;
  return visible ? Ok(undefined) : Err(new TransferOutOfBranchError());
}

export function checkCanAccept(
  viewer: BranchViewer,
  transfer: { toBranchId: string; status: string },
): Result<void, TransferForbiddenError | TransferNotPendingAcceptanceError> {
  if (!seesAllBranches(viewer) && transfer.toBranchId !== viewer.branchId) {
    return Err(new TransferForbiddenError("accept"));
  }
  return transfer.status === "pending"
    ? Ok(undefined)
    : Err(new TransferNotPendingAcceptanceError());
}

export function checkCanCancel(
  viewer: BranchViewer,
  transfer: { fromBranchId: string; status: string },
): Result<void, TransferForbiddenError | TransferNotPendingError> {
  if (!seesAllBranches(viewer) && transfer.fromBranchId !== viewer.branchId) {
    return Err(new TransferForbiddenError("cancel"));
  }
  return transfer.status === "pending" ? Ok(undefined) : Err(new TransferNotPendingError());
}
