import { Err, Ok, type Result } from "oxide.ts";

export const SETTING_MODES = ["fixed", "on_demand"] as const;
export type SettingMode = (typeof SETTING_MODES)[number];

/** How much of an article a branch wants on hand on a day of the week (1 Monday ... 7 Sunday). */
export type WeeklyTarget = { weekday: number; targetQuantity: number };

/**
 * How a branch restocks an article: to a fixed target per weekday, or only when asked for
 * (on demand); and the usage purpose its consumption is booked to by default.
 */
export type BranchSupplySetting = {
  id: string;
  branchId: string;
  supplyId: string;
  mode: SettingMode;
  defaultUsagePurposeId: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  weeklyTargets: WeeklyTarget[];
};

export type NewBranchSupplySetting = Pick<
  BranchSupplySetting,
  "branchId" | "supplyId" | "mode" | "defaultUsagePurposeId" | "active" | "weeklyTargets"
>;

// Rules:
// - each weekday appears once, between 1 and 7, with a whole target of 0 or more;
// - a fixed setting has at least one weekly target; an on-demand one has none;
// - the default usage purpose is active, unless an inactive setting keeps the purpose it had.

export class InvalidWeeklyTargetError extends Error {
  readonly code = "INVALID_WEEKLY_TARGET";
  readonly kind = "invalid";
  constructor() {
    super("Weekly targets need a weekday from 1 to 7 and a whole quantity of 0 or more");
  }
}

export class DuplicateWeekdaysError extends Error {
  readonly code = "DUPLICATE_WEEKDAYS";
  readonly kind = "invalid";
  constructor() {
    super("Weekdays must be unique");
  }
}

export class FixedTargetsRequiredError extends Error {
  readonly code = "FIXED_TARGETS_REQUIRED";
  readonly kind = "invalid";
  constructor() {
    super("Fixed settings require at least one weekly target");
  }
}

export class OnDemandTargetsNotAllowedError extends Error {
  readonly code = "ON_DEMAND_TARGETS_NOT_ALLOWED";
  readonly kind = "invalid";
  constructor() {
    super("On-demand settings cannot have weekly targets");
  }
}

export class UsagePurposeInactiveError extends Error {
  readonly code = "USAGE_PURPOSE_INACTIVE";
  readonly kind = "conflict";
  constructor() {
    super("Usage purpose is inactive");
  }
}

export type SettingRuleError =
  | InvalidWeeklyTargetError
  | DuplicateWeekdaysError
  | FixedTargetsRequiredError
  | OnDemandTargetsNotAllowedError;

export function createBranchSupplySetting(
  data: NewBranchSupplySetting,
): Result<NewBranchSupplySetting, SettingRuleError> {
  const targets = data.weeklyTargets;
  const validTarget = (target: WeeklyTarget) =>
    Number.isInteger(target.weekday) &&
    target.weekday >= 1 &&
    target.weekday <= 7 &&
    Number.isSafeInteger(target.targetQuantity) &&
    target.targetQuantity >= 0;

  if (!targets.every(validTarget)) return Err(new InvalidWeeklyTargetError());
  if (new Set(targets.map((target) => target.weekday)).size !== targets.length) {
    return Err(new DuplicateWeekdaysError());
  }
  if (data.mode === "fixed" && targets.length === 0) return Err(new FixedTargetsRequiredError());
  if (data.mode === "on_demand" && targets.length > 0) {
    return Err(new OnDemandTargetsNotAllowedError());
  }

  return Ok({ ...data, weeklyTargets: targets.toSorted((a, b) => a.weekday - b.weekday) });
}

/**
 * Whether `setting` may book to a purpose that is `purposeActive`. An inactive purpose is only
 * accepted when an inactive setting keeps the purpose it already had.
 */
export function checkDefaultUsagePurpose(
  setting: Pick<NewBranchSupplySetting, "defaultUsagePurposeId" | "active">,
  purposeActive: boolean,
  current: Pick<BranchSupplySetting, "defaultUsagePurposeId"> | undefined,
): Result<void, UsagePurposeInactiveError> {
  const keepsInactivePurpose =
    current?.defaultUsagePurposeId === setting.defaultUsagePurposeId && !setting.active;
  return purposeActive || keepsInactivePurpose
    ? Ok(undefined)
    : Err(new UsagePurposeInactiveError());
}
