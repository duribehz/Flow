import { Err, Ok, type Result } from "oxide.ts";

export const INVENTORY_DAY_STATUSES = ["open", "closed"] as const;
export type InventoryDayStatus = (typeof INVENTORY_DAY_STATUSES)[number];

/**
 * A branch's operational day. Receipts and transfers land on it while it is open; submitting
 * the day's count closes it.
 */
export type InventoryDay = {
  id: string;
  branchId: string;
  businessDate: string;
  status: InventoryDayStatus;
  openedBy: string;
  closedBy: string | null;
  openedAt: Date;
  closedAt: Date | null;
  notes: string | null;
  createdAt: Date;
};

export class InventoryDayNotFoundError extends Error {
  readonly code = "INVENTORY_DAY_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Inventory day not found");
  }
}

export class InventoryDayClosedError extends Error {
  readonly code = "INVENTORY_DAY_CLOSED";
  readonly kind = "conflict";
  constructor(message = "Inventory day is closed") {
    super(message);
  }
}

export class InventoryCountInProgressError extends Error {
  readonly code = "INVENTORY_COUNT_IN_PROGRESS";
  readonly kind = "conflict";
}

export function checkDayOpen(
  day: { status: string } | undefined,
): Result<void, InventoryDayClosedError> {
  return day?.status === "open" ? Ok(undefined) : Err(new InventoryDayClosedError());
}
