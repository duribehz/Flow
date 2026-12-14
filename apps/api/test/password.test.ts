/**
 * Tests for `src/shared/password.ts`: argon2id hashes verify the right password and reject a wrong
 * one, and legacy plain-text passwords are still compared and flagged for rehashing.
 */

import { describe, expect, test } from "bun:test";

import { hashPassword, isLegacyPasswordHash, verifyPassword } from "@/shared/password.js";

describe("passwords", () => {
  test("verifies an argon2id hash", async () => {
    const hash = await hashPassword("long-password-123");

    expect(isLegacyPasswordHash(hash)).toBe(false);
    expect(await verifyPassword("long-password-123", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  test("compares a legacy plain-text password", async () => {
    expect(isLegacyPasswordHash("plain-secret")).toBe(true);
    expect(await verifyPassword("plain-secret", "plain-secret")).toBe(true);
    expect(await verifyPassword("plain-secre", "plain-secret")).toBe(false);
  });
});
