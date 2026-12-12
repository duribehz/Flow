import type { Result } from "oxide.ts";

import type { UnitNotAvailableError } from "../../supplies/entities/entry-unit.js";
import type {
  CountBranchNotFoundError,
  CountSupplyNotAvailableError,
  InventoryCount,
  InventoryCountAlreadyExistsError,
  InventoryCountDetail,
  InventoryCountNotDraftError,
  InventoryCountNotFoundError,
  InventoryCountNotSubmittedError,
  InventoryCountStatus,
  ReceiptInProgressError,
  ReplenishmentAlreadyExistsError,
} from "../entities/inventory-count.js";
import type {
  InventoryDay,
  InventoryDayClosedError,
  InventoryDayNotFoundError,
  InventoryDayStatus,
} from "../entities/inventory-day.js";

export type InventoryDayFilters = {
  branchId?: string;
  businessDate?: string;
  status?: InventoryDayStatus;
};

export type InventoryCountFilters = {
  inventoryDayId?: string;
  branchId?: string;
  status?: InventoryCountStatus;
};

export type NewInventoryDay = { branchId: string; businessDate: string; notes?: string | null };

export type NewInventoryCount = { inventoryDayId: string; notes?: string | null };

/** `closingQuantity` comes in `unitId` (the base unit when none is given); null clears it. */
export type CountedItem = {
  supplyId: string;
  closingQuantity: number | null;
  unitId?: string | null;
};

export type InventoryCountChanges = {
  notes?: string | null;
  items?: CountedItem[];
  /** Replaces the whole "needed" list. */
  requestedSupplyIds?: string[];
};

export type InventorySupply = {
  id: string;
  sku: string;
  name: string;
  active: boolean;
  category: { name: string };
  unit: { symbol: string };
};

export type LastReport = {
  supplyId: string;
  closingQuantity: number | null;
  businessDate: string;
  reportedAt: string | null;
  movementsSince: number;
  currentQuantity: number | null;
};

export type OpenDayError = CountBranchNotFoundError | InventoryDayClosedError;

export type CreateCountError =
  | InventoryDayNotFoundError
  | InventoryDayClosedError
  | InventoryCountAlreadyExistsError;

export type UpdateCountError =
  | InventoryCountNotFoundError
  | InventoryCountNotDraftError
  | InventoryDayNotFoundError
  | CountSupplyNotAvailableError
  | UnitNotAvailableError;

export type SubmitCountError =
  | InventoryCountNotFoundError
  | InventoryCountNotDraftError
  | InventoryDayClosedError
  | ReceiptInProgressError
  | ReplenishmentAlreadyExistsError;

export type ReviewCountError = InventoryCountNotFoundError | InventoryCountNotSubmittedError;

/**
 * Inventory days, their counts and the branch's stock. Each change runs in one transaction that
 * locks what it changes, checks the rules there, and undoes everything on an error.
 */
export interface InventoryRepo {
  /** Every article, by name, with what a count shows of it. */
  findSupplies(): Promise<InventorySupply[]>;
  /** Each article's last counted quantity at the branch, moved by stock movements since. */
  findLastReports(branchId: string): Promise<LastReport[]>;

  /** Opens the branch's day, or answers with the one already open; `created` tells which. */
  openDay(
    actorId: string,
    day: NewInventoryDay,
  ): Promise<Result<{ day: InventoryDay; created: boolean }, OpenDayError>>;
  /** Days, latest first. */
  findDays(filters: InventoryDayFilters): Promise<InventoryDay[]>;
  findDay(id: string): Promise<InventoryDay | undefined>;

  /**
   * Starts the day's count with the branch's tracked articles and those transferred in, each
   * opened at what the latest earlier count left and with what came in during the day.
   */
  createCount(
    actorId: string,
    count: NewInventoryCount,
  ): Promise<Result<InventoryCountDetail, CreateCountError>>;
  /** Counts, latest first. */
  findCounts(filters: InventoryCountFilters): Promise<InventoryCount[]>;
  findCount(id: string): Promise<InventoryCountDetail | undefined>;
  /** Records counted quantities (adding articles not yet in the count), notes and needs. */
  updateCount(
    id: string,
    changes: InventoryCountChanges,
  ): Promise<Result<InventoryCountDetail, UpdateCountError>>;
  /** Submits the count, closes its day and starts the branch's draft replenishment order. */
  submitCount(id: string, actorId: string): Promise<Result<InventoryCountDetail, SubmitCountError>>;
  reviewCount(id: string, actorId: string): Promise<Result<InventoryCountDetail, ReviewCountError>>;
}
