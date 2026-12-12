import { timingSafeEqual } from "node:crypto";

const ARGON2ID_PREFIX = "$argon2id$";

export function hashPassword(password: string) {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

/**
 * Whether `password` matches the stored hash. Some old users still have their password stored
 * as plain text: those are compared in constant time, and `isLegacyPasswordHash` tells callers
 * to replace them with a real hash.
 */
export function verifyPassword(password: string, storedHash: string) {
  if (!isLegacyPasswordHash(storedHash)) return Bun.password.verify(password, storedHash);

  const stored = Buffer.from(storedHash);
  const submitted = Buffer.from(password);
  return Promise.resolve(stored.length === submitted.length && timingSafeEqual(stored, submitted));
}

export function isLegacyPasswordHash(storedHash: string) {
  return !storedHash.startsWith(ARGON2ID_PREFIX);
}
