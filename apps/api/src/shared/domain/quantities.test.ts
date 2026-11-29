import { describe, expect, test } from "bun:test";

import { calculateLineTotal, fromStoredQuantity, toStoredQuantity } from "./quantities.js";

describe("stored quantity helpers", () => {
  test("converts whole and fractional base units to thousandths", () => {
    expect(toStoredQuantity(5)).toBe(5000);
    expect(toStoredQuantity(1.25)).toBe(1250);
    expect(toStoredQuantity(0.291)).toBe(291);
    expect(fromStoredQuantity(1200)).toBe(1.2);
  });

  test("rejects precision beyond thousandths and unsafe values", () => {
    expect(() => toStoredQuantity(1.2345)).toThrow("at most three decimal places");
    expect(() => toStoredQuantity(Number.MAX_SAFE_INTEGER)).toThrow("safe integer range");
    expect(() => fromStoredQuantity(1.2)).toThrow("safe nonnegative integer");
  });

  test("calculates line totals in cents using integer arithmetic and half-up rounding", () => {
    expect(calculateLineTotal(5000, 4000)).toBe(20000);
    expect(calculateLineTotal(500, 1)).toBe(1);
    expect(calculateLineTotal(0, 4000)).toBe(0);
    expect(() => calculateLineTotal(Number.MAX_SAFE_INTEGER, 1001)).toThrow(
      "Line total exceeds the safe integer range",
    );
  });
});
