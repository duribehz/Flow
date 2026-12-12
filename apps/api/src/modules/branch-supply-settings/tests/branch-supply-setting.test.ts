import { describe, expect, test } from "bun:test";

import {
  checkDefaultUsagePurpose,
  createBranchSupplySetting,
  type NewBranchSupplySetting,
} from "../entities/branch-supply-setting.js";

const base: NewBranchSupplySetting = {
  branchId: "branch",
  supplyId: "supply",
  mode: "fixed",
  defaultUsagePurposeId: "purpose",
  active: true,
  weeklyTargets: [
    { weekday: 5, targetQuantity: 0 },
    { weekday: 1, targetQuantity: 20 },
  ],
};

describe("createBranchSupplySetting", () => {
  test("orders weekly targets by weekday", () => {
    expect(
      createBranchSupplySetting(base)
        .unwrap()
        .weeklyTargets.map((t) => t.weekday),
    ).toEqual([1, 5]);
  });

  test("checks targets against the mode", () => {
    const code = (data: Partial<NewBranchSupplySetting>) =>
      createBranchSupplySetting({ ...base, ...data }).unwrapErr().code;

    expect(code({ weeklyTargets: [] })).toBe("FIXED_TARGETS_REQUIRED");
    expect(code({ mode: "on_demand" })).toBe("ON_DEMAND_TARGETS_NOT_ALLOWED");
    expect(code({ weeklyTargets: [{ weekday: 8, targetQuantity: 1 }] })).toBe(
      "INVALID_WEEKLY_TARGET",
    );
    expect(code({ weeklyTargets: [{ weekday: 1, targetQuantity: -1 }] })).toBe(
      "INVALID_WEEKLY_TARGET",
    );
    expect(
      code({
        weeklyTargets: [
          { weekday: 2, targetQuantity: 1 },
          { weekday: 2, targetQuantity: 2 },
        ],
      }),
    ).toBe("DUPLICATE_WEEKDAYS");
  });
});

describe("checkDefaultUsagePurpose", () => {
  const current = { defaultUsagePurposeId: "purpose" };

  test("accepts an active purpose", () => {
    expect(checkDefaultUsagePurpose(base, true, undefined).isOk()).toBe(true);
  });

  test("lets only an inactive setting keep an inactive purpose it had", () => {
    expect(checkDefaultUsagePurpose({ ...base, active: false }, false, current).isOk()).toBe(true);
    expect(checkDefaultUsagePurpose(base, false, current).isErr()).toBe(true);
    expect(checkDefaultUsagePurpose({ ...base, active: false }, false, undefined).isErr()).toBe(
      true,
    );
  });
});
