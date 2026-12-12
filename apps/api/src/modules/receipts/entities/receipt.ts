import { Err, Ok, type Result } from "oxide.ts";

import {
  checkBranchAccess,
  type BranchForbiddenError,
  type BranchViewer,
} from "../../branches/entities/branch.js";
import { InventoryDayClosedError } from "../../inventory/entities/inventory-day.js";
import { calculateLineTotal } from "../../supplies/entities/quantities.js";

export const RECEIPT_STATUSES = ["pending", "in_progress", "completed", "cancelled"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/** How an item arrived: "good", or the kind of incident it has. */
export const RECEIPT_CONDITIONS = [
  "good",
  "missing",
  "damaged",
  "excess",
  "expired",
  "incorrect",
  "other",
] as const;
export type ReceiptCondition = (typeof RECEIPT_CONDITIONS)[number];

/**
 * A branch checking in a shipment: what was expected, what arrived and in what condition.
 * Completing it posts the items that arrived in good condition to the branch's inventory.
 */
export type ReceiptDetail = {
  id: string;
  receiptNumber: string;
  shipmentId: string;
  inventoryDayId: string;
  businessDate: string;
  branch: { id: string; name: string };
  status: ReceiptStatus;
  receivedBy: { id: string; userName: string } | null;
  startedAt: Date | null;
  completedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: ReceiptItem[];
};

export type ReceiptItem = {
  id: string;
  shipmentItemId: string;
  replenishmentRequestItemId: string;
  supply: { id: string; sku: string; name: string };
  usagePurposeId: string;
  usagePurposeName: string;
  expectedQuantity: number;
  receivedQuantity: number;
  entryUnitId: string | null;
  entryUnitBaseQuantity: number | null;
  requestedEntryUnitId: string | null;
  requestedEntryUnitBaseQuantity: number | null;
  unitPriceAtReceipt: number;
  receivedAmount: number;
  condition: ReceiptCondition;
  checkedAt: Date | null;
  createdAt: Date;
};

// Rules:
// - only a dispatched shipment is received, once, and a manager only receives their branch's;
// - a receipt belongs to an inventory day of its branch, which must not be closed;
// - a receipt is changed only while in progress;
// - it completes on an open day, once every item was checked.

export class ReceiptNotFoundError extends Error {
  readonly code = "RECEIPT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Receipt not found");
  }
}

export class ReceiptItemNotFoundError extends Error {
  readonly code = "RECEIPT_ITEM_NOT_FOUND";
  readonly kind = "not_found";
  constructor(message = "Receipt item not found") {
    super(message);
  }
}

export class ShipmentNotFoundError extends Error {
  readonly code = "SHIPMENT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Shipment not found");
  }
}

export class ShipmentNotDispatchedError extends Error {
  readonly code = "SHIPMENT_NOT_DISPATCHED";
  readonly kind = "conflict";
  constructor() {
    super("Only dispatched shipments can be received");
  }
}

export class ReceiptAlreadyExistsError extends Error {
  readonly code = "RECEIPT_ALREADY_EXISTS";
  readonly kind = "conflict";
  constructor() {
    super("A receipt already exists for this shipment");
  }
}

export class ReceiptNotInProgressError extends Error {
  readonly code = "RECEIPT_NOT_IN_PROGRESS";
  readonly kind = "conflict";
  constructor(message = "Receipt is not in progress") {
    super(message);
  }
}

export class ReceiptHasNoItemsError extends Error {
  readonly code = "RECEIPT_HAS_NO_ITEMS";
  readonly kind = "conflict";
  constructor() {
    super("Receipt has no items");
  }
}

export class ReceiptItemsNotReviewedError extends Error {
  readonly code = "RECEIPT_ITEMS_NOT_REVIEWED";
  readonly kind = "invalid";
  constructor() {
    super("Review every receipt item before completing the receipt");
  }
}

export class InvalidReceiptAmountError extends Error {
  readonly code = "INVALID_RECEIPT_AMOUNT";
  readonly kind = "invalid";
}

/** Whether `viewer` may start receiving `shipment`. */
export function checkReceivable(
  shipment: { branchId: string; status: string },
  viewer: BranchViewer | undefined,
): Result<void, BranchForbiddenError | ShipmentNotDispatchedError> {
  if (viewer) {
    const access = checkBranchAccess(viewer, shipment.branchId);
    if (access.isErr()) return access;
  }
  return shipment.status === "dispatched" ? Ok(undefined) : Err(new ShipmentNotDispatchedError());
}

export function checkInProgress(
  receipt: { status: string },
  message?: string,
): Result<void, ReceiptNotInProgressError> {
  return receipt.status === "in_progress"
    ? Ok(undefined)
    : Err(new ReceiptNotInProgressError(message));
}

/** Whether a receipt on a day in `dayStatus`, with these items, can be completed. */
export function checkCompletable(
  dayStatus: string | undefined,
  items: readonly { checkedAt: Date | null }[],
): Result<void, InventoryDayClosedError | ReceiptHasNoItemsError | ReceiptItemsNotReviewedError> {
  if (dayStatus !== "open") {
    return Err(new InventoryDayClosedError("Receipt cannot complete on a closed inventory day"));
  }
  if (items.length === 0) return Err(new ReceiptHasNoItemsError());
  if (items.some((item) => !item.checkedAt)) return Err(new ReceiptItemsNotReviewedError());
  return Ok(undefined);
}

/** What the received quantity is worth at the price the article had when it was ordered. */
export function receivedAmount(
  storedQuantity: number,
  unitPrice: number,
): Result<number, InvalidReceiptAmountError> {
  try {
    return Ok(calculateLineTotal(storedQuantity, unitPrice));
  } catch (error) {
    if (error instanceof RangeError) return Err(new InvalidReceiptAmountError(error.message));
    throw error;
  }
}

/** Only items that arrived in good condition count as received stock. */
export function acceptedQuantity(item: { condition: ReceiptCondition; receivedQuantity: number }) {
  return item.condition === "good" ? item.receivedQuantity : 0;
}
