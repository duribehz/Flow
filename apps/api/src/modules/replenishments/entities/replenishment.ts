import { Err, Ok, type Result } from "oxide.ts";

import { calculateLineTotal } from "../../supplies/entities/quantities.js";

export const REPLENISHMENT_STATUSES = [
  "draft",
  "submitted",
  "rejected",
  "fulfilled",
  "cancelled",
] as const;
export type ReplenishmentStatus = (typeof REPLENISHMENT_STATUSES)[number];

type Person = { id: string; userName: string };
type Branch = { id: string; name: string };

/**
 * What a branch asks the warehouse for after an inventory count. It is edited as a draft;
 * submitting it ships it and starts its receipt; completing the receipt fulfils it.
 */
export type ReplenishmentDetail = {
  id: string;
  requestNumber: string;
  inventoryCountId: string;
  status: ReplenishmentStatus;
  branch: Branch;
  requestedBy: Person;
  submittedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: ReplenishmentItem[];
};

export type ReplenishmentItem = {
  id: string;
  supply: { id: string; sku: string; name: string };
  category: { id: string; name: string };
  unit: { id: string; name: string; symbol: string };
  usagePurposeId: string;
  usagePurposeName: string;
  supplier: { id: string; name: string } | null;
  existenceQuantity: number | null;
  suggestedQuantity: number | null;
  requestedQuantity: number;
  fulfilledQuantity: number;
  entryUnitId: string | null;
  entryUnitBaseQuantity: number | null;
  unitCost: number;
  lineTotal: number;
  lineTotalAdjustedAt: Date | null;
  createdAt: Date;
};

export type SubmittedReplenishment = {
  id: string;
  requestNumber: string;
  branch: Branch;
  status: "submitted";
  requestedBy: Person;
  submittedAt: Date | null;
  createdAt: Date;
};

export type DraftReplenishment = {
  id: string;
  requestNumber: string;
  inventoryCountId: string;
  branch: Branch;
  status: "draft";
  requestedBy: Person;
  createdAt: Date;
  updatedAt: Date;
};

// Rules:
// - only drafts are edited or submitted;
// - a line orders an active article, for an active usage purpose, from one of the article's
//   suppliers (its first by name when none is chosen), in the base unit or one of its units;
// - a draft is submitted when it has lines and every line asks for more than zero;
// - subtotals are corrected by hand only once the request was submitted or fulfilled.

export class ReplenishmentNotFoundError extends Error {
  readonly code = "REPLENISHMENT_NOT_FOUND";
  readonly kind = "not_found";
  constructor(message = "Replenishment not found") {
    super(message);
  }
}

export class ReplenishmentNotDraftError extends Error {
  readonly code = "REPLENISHMENT_NOT_DRAFT";
  readonly kind = "conflict";
  constructor() {
    super("Replenishment is not a draft");
  }
}

export class ReplenishmentItemNotFoundError extends Error {
  readonly code = "REPLENISHMENT_ITEM_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Request item not found");
  }
}

export class ActiveSupplyNotFoundError extends Error {
  readonly code = "SUPPLY_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Active supply not found");
  }
}

export class ActiveUsagePurposeNotFoundError extends Error {
  readonly code = "USAGE_PURPOSE_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Active usage purpose not found");
  }
}

export class SupplierNotAvailableError extends Error {
  readonly code = "SUPPLIER_NOT_AVAILABLE";
  readonly kind = "invalid";
  constructor() {
    super("The article is not sold by that supplier");
  }
}

export class ItemsRequirePositiveQuantityError extends Error {
  readonly code = "REPLENISHMENT_ITEMS_REQUIRE_POSITIVE_QUANTITY";
  readonly kind = "invalid";
  constructor() {
    super("A replenishment request requires items with positive requested quantities");
  }
}

export class ReplenishmentNotClosedError extends Error {
  readonly code = "REPLENISHMENT_NOT_CLOSED";
  readonly kind = "conflict";
  constructor() {
    super("Subtotals can only be adjusted once the order was sent or received");
  }
}

export class InvalidReplenishmentAmountError extends Error {
  readonly code = "INVALID_REPLENISHMENT_AMOUNT";
  readonly kind = "invalid";
}

export class ShipmentAlreadyExistsError extends Error {
  readonly code = "SHIPMENT_ALREADY_EXISTS";
  readonly kind = "conflict";
  constructor() {
    super("A shipment already exists for this request");
  }
}

export function checkDraft(request: { status: string }): Result<void, ReplenishmentNotDraftError> {
  return request.status === "draft" ? Ok(undefined) : Err(new ReplenishmentNotDraftError());
}

export function checkSubmittable(
  items: readonly { requestedQuantity: number }[],
): Result<void, ItemsRequirePositiveQuantityError> {
  const ready = items.length > 0 && items.every((item) => item.requestedQuantity > 0);
  return ready ? Ok(undefined) : Err(new ItemsRequirePositiveQuantityError());
}

export function checkAdjustable(request: {
  status: string;
}): Result<void, ReplenishmentNotClosedError> {
  return request.status === "submitted" || request.status === "fulfilled"
    ? Ok(undefined)
    : Err(new ReplenishmentNotClosedError());
}

/** What a line costs: its quantity (in thousandths of the base unit) at the unit cost. */
export function lineTotal(
  storedQuantity: number,
  unitCost: number,
): Result<number, InvalidReplenishmentAmountError> {
  try {
    return Ok(calculateLineTotal(storedQuantity, unitCost));
  } catch (error) {
    if (error instanceof RangeError) return Err(new InvalidReplenishmentAmountError(error.message));
    throw error;
  }
}

/**
 * The supplier a line is ordered from, given the article's suppliers ordered by name: the
 * chosen one, which must be among them, or else the first (none when it has no suppliers).
 */
export function supplierFor(
  chosenSupplierId: string | undefined,
  articleSupplierIds: readonly string[],
): Result<string | null, SupplierNotAvailableError> {
  if (!chosenSupplierId) return Ok(articleSupplierIds[0] ?? null);
  return articleSupplierIds.includes(chosenSupplierId)
    ? Ok(chosenSupplierId)
    : Err(new SupplierNotAvailableError());
}
