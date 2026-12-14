/** How many times to retry when a generated short code is already taken. */
export const MAX_SHORT_CODE_ATTEMPTS = 3;

/**
 * The 8-character code people see for a record (article code, order, receipt, transfer...):
 * the random tail of a UUID v7, uppercased, e.g. "78461FBF".
 */
export function generateShortCode() {
  return Bun.randomUUIDv7().replaceAll("-", "").slice(-8).toUpperCase();
}
