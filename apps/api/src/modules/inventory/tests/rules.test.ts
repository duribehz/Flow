import { describe, expect, test } from "bun:test";

import {
  checkCountDraft,
  latestCountBySupply,
  requestedChanges,
} from "../entities/inventory-count.js";
import { checkDayOpen } from "../entities/inventory-day.js";

const a = "40000000-0000-4000-8000-000000000001";
const b = "40000000-0000-4000-8000-000000000002";
const c = "40000000-0000-4000-8000-000000000003";

describe("inventory rules", () => {
  test("days must be open and counts drafts", () => {
    expect(checkDayOpen({ status: "open" }).isOk()).toBe(true);
    expect(checkDayOpen({ status: "closed" }).unwrapErr().code).toBe("INVENTORY_DAY_CLOSED");
    expect(checkDayOpen(undefined).isErr()).toBe(true);
    expect(checkCountDraft({ status: "submitted" }).unwrapErr().code).toBe(
      "INVENTORY_COUNT_NOT_DRAFT",
    );
  });

  test("a new needed list adds and removes articles", () => {
    expect(requestedChanges([a, b], [b, c, c])).toEqual({ added: [c], removed: [a] });
    expect(requestedChanges([a], [a])).toEqual({ added: [], removed: [] });
  });

  test("opening quantities come from each article's latest counted row", () => {
    const newer = new Date("2026-12-10T20:00:00.000Z");
    const older = new Date("2026-12-09T20:00:00.000Z");
    const latest = latestCountBySupply([
      { supplyId: a, closingQuantity: null, countedAt: newer },
      { supplyId: a, closingQuantity: 1500, countedAt: older },
      { supplyId: b, closingQuantity: 0, countedAt: newer },
      { supplyId: b, closingQuantity: 900, countedAt: older },
    ]);

    expect(latest.get(a)).toEqual({ closingQuantity: 1500, countedAt: older });
    expect(latest.get(b)).toEqual({ closingQuantity: 0, countedAt: newer });
    expect(latest.has(c)).toBe(false);
  });
});
