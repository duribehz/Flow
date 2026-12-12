import { Err, Ok, type Result } from "oxide.ts";

export const INVENTORY_COUNT_STATUSES = ["draft", "submitted", "reviewed"] as const;
export type InventoryCountStatus = (typeof INVENTORY_COUNT_STATUSES)[number];

/**
 * The closing count of a branch's day: how much of each article is left, and which articles
 * the branch needs. Submitting it closes the day and starts the branch's draft order.
 */
export type InventoryCount = {
  id: string;
  inventoryDayId: string;
  branchId: string;
  status: InventoryCountStatus;
  notes: string | null;
  createdBy: string;
  submittedBy: string | null;
  reviewedBy: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  createdAt: Date;
};

export type InventoryCountDetail = InventoryCount & {
  items: InventoryCountItem[];
  /** Articles the branch needs, in the order they were added. */
  requestedSupplyIds: string[];
};

/** Quantities are in thousandths of the article's base unit. */
export type InventoryCountItem = {
  id: string;
  inventoryCountId: string;
  supplyId: string;
  counted: boolean;
  /** What the last earlier count left. */
  openingQuantity: number | null;
  /** What receipts and transfers brought in during the day. */
  receivedQuantity: number | null;
  closingQuantity: number | null;
  entryUnitId: string | null;
  entryUnitBaseQuantity: number | null;
  lastCountedAt: Date | null;
  reportedAt: Date | null;
  createdAt: Date;
};

// Rules:
// - a day has one count; it is created and submitted while the day is open;
// - a count is changed only as a draft, and submitted once no receipt is still being received;
// - only submitted counts are reviewed;
// - an article's opening quantity is what the latest earlier count of it left.

export class InventoryCountNotFoundError extends Error {
  readonly code = "INVENTORY_COUNT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Inventory count not found");
  }
}

export class InventoryCountAlreadyExistsError extends Error {
  readonly code = "INVENTORY_COUNT_ALREADY_EXISTS";
  readonly kind = "conflict";
  constructor() {
    super("An inventory count already exists for this day");
  }
}

export class InventoryCountNotDraftError extends Error {
  readonly code = "INVENTORY_COUNT_NOT_DRAFT";
  readonly kind = "conflict";
  constructor() {
    super("Inventory count is not a draft");
  }
}

export class InventoryCountNotSubmittedError extends Error {
  readonly code = "INVENTORY_COUNT_NOT_SUBMITTED";
  readonly kind = "conflict";
  constructor() {
    super("Inventory count is not submitted");
  }
}

export class ReceiptInProgressError extends Error {
  readonly code = "RECEIPT_IN_PROGRESS";
  readonly kind = "conflict";
  constructor() {
    super("Complete or cancel receipts before submitting the inventory count");
  }
}

export class ReplenishmentAlreadyExistsError extends Error {
  readonly code = "REPLENISHMENT_ALREADY_EXISTS";
  readonly kind = "conflict";
  constructor() {
    super("A replenishment request already exists for this count");
  }
}

export class CountBranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}

export class CountSupplyNotAvailableError extends Error {
  readonly code = "SUPPLY_NOT_AVAILABLE";
  readonly kind = "not_found";
  constructor() {
    super("One or more supplies are unavailable");
  }
}

export function checkCountDraft(count: {
  status: string;
}): Result<void, InventoryCountNotDraftError> {
  return count.status === "draft" ? Ok(undefined) : Err(new InventoryCountNotDraftError());
}

/** Which articles a new "needed" list adds and removes, keeping the old order of the rest. */
export function requestedChanges(current: readonly string[], wanted: readonly string[]) {
  const unique = [...new Set(wanted)];
  return {
    added: unique.filter((supplyId) => !current.includes(supplyId)),
    removed: current.filter((supplyId) => !unique.includes(supplyId)),
  };
}

/**
 * Each article's latest count, from earlier counted rows ordered newest first; rows without a
 * closing quantity are skipped.
 */
export function latestCountBySupply(
  rows: readonly { supplyId: string; closingQuantity: number | null; countedAt: Date | null }[],
) {
  const latest = new Map<string, { closingQuantity: number; countedAt: Date | null }>();
  for (const row of rows) {
    if (!latest.has(row.supplyId) && row.closingQuantity !== null) {
      latest.set(row.supplyId, {
        closingQuantity: Number(row.closingQuantity),
        countedAt: row.countedAt,
      });
    }
  }
  return latest;
}
