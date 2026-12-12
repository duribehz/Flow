import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { UserProfile } from "../../users/entities/user.js";
import { sessionExpiry } from "../entities/session.js";
import type { AuthRepo } from "../interfaces/auth-repo.js";
import { InvalidCredentialsError } from "./errors.js";

export const LoginRequest = z
  .object({
    userName: z.string().trim().min(1).max(100).toLowerCase(),
    password: z.string().min(1).max(200),
  })
  .openapi("Login");

export type LoginRequest = z.infer<typeof LoginRequest>;

export type LoginDeps = {
  authRepo: AuthRepo;
  verifyPassword: (password: string, storedHash: string) => Promise<boolean>;
  /** Whether a stored hash is an old plain-text password, to be replaced on sign-in. */
  isLegacyPasswordHash: (storedHash: string) => boolean;
  hashPassword: (password: string) => Promise<string>;
  generateToken: () => string;
  hashToken: (token: string) => string;
  now: () => Date;
};

/** Starts a session for an active user whose password matches. */
export async function loginUseCase(
  data: LoginRequest,
  client: { ipAddress: string | null; userAgent: string | null },
  deps: LoginDeps,
): Promise<Result<{ token: string; expiresAt: Date; user: UserProfile }, InvalidCredentialsError>> {
  const credentials = await deps.authRepo.findCredentials(data.userName);
  if (!credentials?.active) return Err(new InvalidCredentialsError());
  if (!(await deps.verifyPassword(data.password, credentials.passwordHash))) {
    return Err(new InvalidCredentialsError());
  }
  if (deps.isLegacyPasswordHash(credentials.passwordHash)) {
    await deps.authRepo.setPasswordHash(credentials.userId, await deps.hashPassword(data.password));
  }

  const token = deps.generateToken();
  const expiresAt = sessionExpiry(deps.now());
  await deps.authRepo.createSession({
    userId: credentials.userId,
    tokenHash: deps.hashToken(token),
    expiresAt,
    ...client,
  });

  const user = await deps.authRepo.findActiveProfile(credentials.userId);
  if (!user) return Err(new InvalidCredentialsError("User is not active"));
  return Ok({ token, expiresAt, user });
}
