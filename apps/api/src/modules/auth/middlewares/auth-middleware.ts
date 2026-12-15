import type { MiddlewareHandler } from "hono";

import { hashSessionToken } from "@/modules/auth/entities/session-token.js";
import { SESSION_LIFETIME_MS } from "@/modules/auth/entities/session.js";
import { DrizzleAuthRepo } from "@/modules/auth/repositories/auth-repo.js";
import { authenticateSessionUseCase } from "@/modules/auth/usecases/authenticate-session.js";
import type { State } from "@/shared/state.js";

const SESSION_COOKIE_MAX_AGE_SECONDS = SESSION_LIFETIME_MS / 1000;

export const AUTH_SESSION_COOKIE = "flow_session";

export function readSessionToken(cookieHeader: string | undefined) {
  if (!cookieHeader) return undefined;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_SESSION_COOKIE}=`));
  return cookie?.slice(AUTH_SESSION_COOKIE.length + 1) || undefined;
}

export function sessionCookie(token: string, secure: boolean) {
  return `${AUTH_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}${secure ? "; Secure" : ""}`;
}

export function clearedSessionCookie(secure: boolean) {
  return `${AUTH_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export const authenticateRequest: MiddlewareHandler<State> = async (context, next) => {
  const path = new URL(context.req.url).pathname;
  if (path === "/v1/openapi.json" || path === "/docs/scalar") return next();

  const method = context.req.method.toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const origin = context.req.header("Origin");
    if (origin && origin !== (process.env.WEB_ORIGIN ?? "http://localhost:5173")) {
      return context.json(
        { error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed" } },
        403,
      );
    }
  }

  const token = readSessionToken(context.req.header("Cookie"));
  if (!token) {
    if (path === "/v1/auth/login" || path === "/v1/auth/logout") return next();
    return context.json({ error: { code: "UNAUTHENTICATED", message: "Sign in required" } }, 401);
  }

  const authenticated = await authenticateSessionUseCase(token, {
    authRepo: new DrizzleAuthRepo(context.get("db")),
    hashToken: hashSessionToken,
    now: () => new Date(),
  });
  if (!authenticated) {
    if (path === "/v1/auth/login" || path === "/v1/auth/logout") return next();
    return context.json({ error: { code: "UNAUTHENTICATED", message: "Session expired" } }, 401);
  }

  const { session, tokenHash, renewed } = authenticated;
  if (renewed) context.header("Set-Cookie", sessionCookie(token, useSecureCookie(context.req.url)));
  context.set("userId", session.userId);
  context.set("userName", session.userName);
  context.set("userRole", session.role);
  context.set("branchId", session.branchId);
  context.set("sessionId", session.sessionId);
  context.set("sessionTokenHash", tokenHash);
  await next();
};

export const authorizeRoleRoutes: MiddlewareHandler<State> = async (context, next) => {
  const path = new URL(context.req.url).pathname;
  if (path === "/v1/openapi.json" || path === "/docs/scalar" || path.startsWith("/v1/auth/")) {
    return next();
  }

  const role = context.get("userRole");
  if (role === "super_admin") return next();
  if (role === "admin") {
    if (path === "/v1/users" || path.startsWith("/v1/users/")) {
      return context.json(
        { error: { code: "FORBIDDEN", message: "Insufficient permissions" } },
        403,
      );
    }
    return next();
  }

  // Managers never delete anything; deleting operational records is reserved for admins.
  if (context.req.method === "DELETE") {
    return context.json({ error: { code: "FORBIDDEN", message: "Insufficient permissions" } }, 403);
  }

  const managerAllowed =
    (path === "/v1/branches" && context.req.method === "GET") ||
    (path === "/v1/inventory/supplies" && context.req.method === "GET") ||
    (path === "/v1/inventory/last-reports" && context.req.method === "GET") ||
    (path === "/v1/supplies" && context.req.method === "GET") ||
    path === "/v1/inventory-days" ||
    path.startsWith("/v1/inventory-days/") ||
    path === "/v1/inventory-counts" ||
    (path.startsWith("/v1/inventory-counts/") && !path.endsWith("/review")) ||
    path === "/v1/receipts" ||
    path.startsWith("/v1/receipts/") ||
    (path === "/v1/receivable-orders" && context.req.method === "GET") ||
    path === "/v1/incidents" ||
    path.startsWith("/v1/incidents/") ||
    path === "/v1/transfers" ||
    path.startsWith("/v1/transfers/") ||
    (/^\/v1\/replenishments\/[0-9a-f-]+\/receipts$/i.test(path) && context.req.method === "POST");

  const managerReviewQueue =
    path === "/v1/inventory-counts" &&
    context.req.method === "GET" &&
    new URL(context.req.url).searchParams.get("status") === "submitted";

  if (!managerAllowed || managerReviewQueue) {
    return context.json({ error: { code: "FORBIDDEN", message: "Insufficient permissions" } }, 403);
  }
  await next();
};

function useSecureCookie(url: string) {
  return process.env.NODE_ENV === "production" || url.startsWith("https://");
}
