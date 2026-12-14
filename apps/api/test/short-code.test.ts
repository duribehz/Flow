/**
 * Tests for `src/shared/short-code.ts`: the short codes people see for records are 8 uppercase
 * hex characters and do not repeat across consecutive calls.
 */

import { describe, expect, test } from "bun:test";

import { generateShortCode } from "@/shared/short-code.js";

describe("generateShortCode", () => {
  test("returns 8 uppercase hex characters", () => {
    expect(generateShortCode()).toMatch(/^[0-9A-F]{8}$/);
  });

  test("does not repeat across consecutive calls", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateShortCode()));
    expect(codes.size).toBe(200);
  });
});
