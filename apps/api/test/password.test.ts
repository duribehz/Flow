/**
 * Tests for `src/shared/password.ts`: passwords are stored as argon2id hashes, which verify the
 * right password and reject a wrong one.
 */

import { describe, expect, test } from "bun:test";

import { hashPassword, verifyPassword } from "@/shared/password.js";

describe("passwords", () => {
  test("verifies an argon2id hash", async () => {
    const hash = await hashPassword("long-password-123");

    expect(hash).toStartWith("$argon2id$");
    expect(await verifyPassword("long-password-123", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });
});
