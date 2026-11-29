import { describe, expect, test } from "bun:test";

import { generateSupplyCode } from "./supply-code.js";

describe("generateSupplyCode", () => {
  test("returns 8 uppercase hex characters", () => {
    expect(generateSupplyCode()).toMatch(/^[0-9A-F]{8}$/);
  });

  test("does not repeat across consecutive calls", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateSupplyCode()));
    expect(codes.size).toBe(200);
  });
});
