import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import { hashSessionToken } from "@/infrastructure/session-token.js";
import type { UserProfile } from "../../users/entities/user.js";
import type { AuthRepo, Credentials, NewSession } from "../interfaces/auth-repo.js";

const now = new Date("2026-11-01T12:00:00.000Z");
const user: UserProfile = {
  id: "10000000-0000-4000-8000-000000000001",
  userName: "dario",
  firstName: null,
  lastName: null,
  role: "super_admin",
  branch: null,
  active: true,
  createdAt: now,
};
// An old user whose password is still stored as plain text: signing in replaces it.
const credentials: Credentials = {
  userId: user.id,
  role: user.role,
  active: true,
  passwordHash: "long-password-123",
};

// Only the Drizzle repo is replaced: the routes run the real use cases.
const authRepo = {
  findCredentials: mock(async (_userName: string): Promise<Credentials | undefined> => credentials),
  setPasswordHash: mock(async (_userId: string, _passwordHash: string) => {}),
  createSession: mock(async (_session: NewSession) => {}),
  findLiveSession: mock(async () => undefined),
  touchSession: mock(async () => {}),
  revokeSession: mock(async (_tokenHash: string, _now: Date) => {}),
  findActiveProfile: mock(async (_userId: string): Promise<UserProfile | undefined> => user),
} satisfies AuthRepo;

mock.module("../repositories/auth-repo.js", () => ({
  DrizzleAuthRepo: function () {
    return authRepo;
  },
}));

const { authRouter } = await import("../routers/auth.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", user.id);
    context.set("userName", user.userName);
    context.set("userRole", user.role);
    context.set("branchId", null);
    context.set("sessionId", "20000000-0000-4000-8000-000000000001");
    context.set("sessionTokenHash", "hash:opaque-session-token");
    await next();
  });
  app.route("/v1/auth", authRouter);
  configureOpenApi(app);
  return app;
}

beforeEach(() => {
  for (const fn of Object.values(authRepo)) fn.mockClear();
});

function login(body: unknown) {
  return createTestApp().request("/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "user-agent": "test-agent" },
    body: JSON.stringify(body),
  });
}

describe("authentication routes", () => {
  test("creates a secure http-only session cookie on login", async () => {
    const response = await login({ userName: " DARIO ", password: "long-password-123" });

    expect(response.status).toBe(200);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(await response.json()).toMatchObject({
      data: { userName: "dario", role: "super_admin" },
    });
    expect(authRepo.findCredentials).toHaveBeenCalledWith("dario");

    // Only the hash of the token in the cookie is stored.
    const token = /flow_session=([^;]+)/.exec(cookie)?.[1] ?? "";
    expect(token.length).toBeGreaterThan(20);
    expect(authRepo.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: user.id,
        tokenHash: hashSessionToken(token),
        ipAddress: null,
        userAgent: "test-agent",
      }),
    );
  });

  test("replaces a plain-text password with a hash on login", async () => {
    await login({ userName: "dario", password: "long-password-123" });

    const [userId, passwordHash] = authRepo.setPasswordHash.mock.calls[0] ?? [];
    expect(userId).toBe(user.id);
    expect(passwordHash).toStartWith("$argon2id$");
  });

  test("refuses a wrong password", async () => {
    const response = await login({ userName: "dario", password: "wrong-password" });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid user name or password" },
    });
    expect(authRepo.createSession).not.toHaveBeenCalled();
  });

  test("refuses an inactive user", async () => {
    authRepo.findCredentials.mockImplementationOnce(async () => ({
      ...credentials,
      active: false,
    }));
    const response = await login({ userName: "dario", password: "long-password-123" });

    expect(response.status).toBe(401);
    expect(authRepo.createSession).not.toHaveBeenCalled();
  });

  test("returns the current user and revokes the session on logout", async () => {
    const app = createTestApp();
    const me = await app.request("/v1/auth/me");
    const logout = await app.request("/v1/auth/logout", {
      method: "POST",
      headers: { Cookie: "flow_session=opaque-session-token" },
    });

    expect(me.status).toBe(200);
    expect((await me.json()).data).toMatchObject({ id: user.id, role: user.role });
    expect(logout.status).toBe(204);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(authRepo.revokeSession.mock.calls[0]?.[0]).toBe(
      hashSessionToken("opaque-session-token"),
    );
  });

  test("answers 401 for /me when the user is no longer active", async () => {
    authRepo.findActiveProfile.mockImplementationOnce(async () => undefined);
    const response = await createTestApp().request("/v1/auth/me");

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Sign in required" },
    });
  });
});
