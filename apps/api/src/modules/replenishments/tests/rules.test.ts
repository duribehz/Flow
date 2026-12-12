import { describe, expect, test } from "bun:test";

import {
  checkAdjustable,
  checkDraft,
  checkSubmittable,
  lineTotal,
  supplierFor,
} from "../entities/replenishment.js";

const first = "60000000-0000-4000-8000-000000000001";
const second = "60000000-0000-4000-8000-000000000002";

describe("replenishment rules", () => {
  test("only drafts are edited", () => {
    expect(checkDraft({ status: "draft" }).isOk()).toBe(true);
    expect(checkDraft({ status: "submitted" }).unwrapErr().code).toBe("REPLENISHMENT_NOT_DRAFT");
  });

  test("a draft is submitted with lines that all ask for something", () => {
    expect(checkSubmittable([{ requestedQuantity: 1000 }]).isOk()).toBe(true);
    expect(checkSubmittable([]).unwrapErr().code).toBe(
      "REPLENISHMENT_ITEMS_REQUIRE_POSITIVE_QUANTITY",
    );
    expect(checkSubmittable([{ requestedQuantity: 1000 }, { requestedQuantity: 0 }]).isErr()).toBe(
      true,
    );
  });

  test("subtotals are corrected once the order was sent or received", () => {
    expect(checkAdjustable({ status: "submitted" }).isOk()).toBe(true);
    expect(checkAdjustable({ status: "fulfilled" }).isOk()).toBe(true);
    expect(checkAdjustable({ status: "draft" }).unwrapErr().code).toBe("REPLENISHMENT_NOT_CLOSED");
  });

  test("orders from the chosen supplier, or else the article's first", () => {
    expect(supplierFor(undefined, [first, second]).unwrap()).toBe(first);
    expect(supplierFor(undefined, []).unwrap()).toBeNull();
    expect(supplierFor(second, [first, second]).unwrap()).toBe(second);
    expect(supplierFor("60000000-0000-4000-8000-000000000003", [first]).unwrapErr().code).toBe(
      "SUPPLIER_NOT_AVAILABLE",
    );
  });

  test("prices a line and refuses amounts out of range", () => {
    expect(lineTotal(2500, 1000).unwrap()).toBe(2500);
    expect(lineTotal(-1, 1000).unwrapErr().code).toBe("INVALID_REPLENISHMENT_AMOUNT");
  });
});
