export function hashPassword(password: string) {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

/** Whether `password` matches the stored argon2id hash. */
export function verifyPassword(password: string, storedHash: string) {
  return Bun.password.verify(password, storedHash);
}
