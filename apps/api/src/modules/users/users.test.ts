import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/shared/infrastructure/database/client.js";
import { configureOpenApi } from "@/shared/infrastructure/http/openapi.js";
import type { State } from "@/shared/infrastructure/http/state.js";

const now = new Date("2026-11-01T12:00:00.000Z");
const user = {
  id: "10000000-0000-4000-8000-000000000001",
  userName: "manager.one",
  firstName: "Ana",
  lastName: "López García",
  role: "manager" as const,
  branch: { id: "20000000-0000-4000-8000-000000000001", name: "Centro" },
  active: true,
  createdAt: now,
};
const listUsersUseCase = mock(async () => [user]);
const createUserUseCase = mock(async () => user);
const deleteUserPermanentlyUseCase = mock(async (_actorId: string, targetId: string) => ({
  id: targetId,
}));

mock.module("./users.usecases.js", () => ({
  listUsersUseCase,
  createUserUseCase,
  updateUserUseCase: async () => ({ user: undefined, actorId: "" }),
  deactivateUserUseCase: async () => undefined,
  deleteUserPermanentlyUseCase,
}));

const { usersRouter } = await import("./users.router.js");
const testDb = {} as Executor;

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", testDb);
    context.set("userId", user.id);
    context.set("userName", "root");
    context.set("userRole", "super_admin");
    context.set("branchId", null);
    context.set("sessionId", "30000000-0000-4000-8000-000000000001");
    context.set("sessionTokenHash", "test-hash");
    await next();
  });
  app.route("/v1/users", usersRouter);
  configureOpenApi(app);
  return app;
}

beforeEach(() => {
  listUsersUseCase.mockClear();
  createUserUseCase.mockClear();
  deleteUserPermanentlyUseCase.mockClear();
});

describe("user administration routes", () => {
  test("lists users without exposing passwords", async () => {
    const response = await createTestApp().request("/v1/users");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data[0]).toMatchObject({ userName: "manager.one", role: "manager" });
    expect(body.data[0].passwordHash).toBeUndefined();
  });

  test("requires a branch when creating a manager", async () => {
    const response = await createTestApp().request("/v1/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Luis",
        lastName: "Pérez",
        userName: "manager.two",
        password: "long-password-123",
        role: "manager",
      }),
    });

    expect(response.status).toBe(400);
    expect(createUserUseCase).not.toHaveBeenCalled();
  });

  test("requires first and last name when creating a user", async () => {
    const response = await createTestApp().request("/v1/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userName: "admin.two",
        password: "long-password-123",
        role: "admin",
        firstName: "  ",
      }),
    });

    expect(response.status).toBe(400);
    expect(createUserUseCase).not.toHaveBeenCalled();
  });

  test("returns the user's first and last name", async () => {
    const response = await createTestApp().request("/v1/users");
    const body = await response.json();

    expect(body.data[0]).toMatchObject({ firstName: "Ana", lastName: "López García" });
  });

  test("permanently deletes a user through the dedicated route", async () => {
    const targetId = "10000000-0000-4000-8000-000000000002";
    const response = await createTestApp().request(`/v1/users/${targetId}/permanent`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: targetId } });
    expect(deleteUserPermanentlyUseCase).toHaveBeenCalledWith(user.id, targetId, testDb);
  });

  test("rejects an invalid user id when deleting permanently", async () => {
    const response = await createTestApp().request("/v1/users/not-a-uuid/permanent", {
      method: "DELETE",
    });

    expect(response.status).toBe(400);
    expect(deleteUserPermanentlyUseCase).not.toHaveBeenCalled();
  });
});
