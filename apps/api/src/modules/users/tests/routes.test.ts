import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { NewUser, User, UserChanges, UserProfile } from "../entities/user.js";
import type { UpdateUserOutcome, UserRepo } from "../interfaces/user-repo.js";

const now = new Date("2026-11-01T12:00:00.000Z");
const actorId = "10000000-0000-4000-8000-000000000009";
const branch = { id: "20000000-0000-4000-8000-000000000001", name: "Centro" };
const profile: UserProfile = {
  id: "10000000-0000-4000-8000-000000000001",
  userName: "manager.one",
  firstName: "Ana",
  lastName: "López García",
  role: "manager",
  branch,
  active: true,
  createdAt: now,
};
const stored: User = {
  ...profile,
  passwordHash: "$argon2id$stored",
  branchId: branch.id,
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const userRepo = {
  findAll: mock(async () => [profile]),
  findById: mock(async (_id: string): Promise<User | undefined> => stored),
  insert: mock(async (_user: NewUser): Promise<UserProfile | undefined> => profile),
  update: mock(async (_id: string, changes: UserChanges): Promise<UpdateUserOutcome> => ({
    status: "updated",
    user: { ...profile, ...changes },
  })),
  branchExists: mock(async (_branchId: string) => true),
  deleteWithHistory: mock(async (id: string): Promise<{ id: string } | undefined> => ({ id })),
} satisfies UserRepo;

mock.module("../repositories/user-repo.js", () => ({
  DrizzleUserRepo: function () {
    return userRepo;
  },
}));

const { usersRouter } = await import("../routers/users.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", actorId);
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

function send(method: string, path: string, body?: unknown) {
  return createTestApp().request(`/v1/users${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  for (const fn of Object.values(userRepo)) fn.mockClear();
});

describe("user administration routes", () => {
  test("lists users without exposing passwords", async () => {
    const response = await createTestApp().request("/v1/users");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data[0]).toMatchObject({
      userName: "manager.one",
      role: "manager",
      firstName: "Ana",
      lastName: "López García",
    });
    expect(body.data[0].passwordHash).toBeUndefined();
  });

  test("creates a manager with a hashed password", async () => {
    const response = await send("POST", "", {
      firstName: "Luis",
      lastName: "Pérez",
      userName: " Manager.Two ",
      password: "long-password-123",
      role: "manager",
      branchId: branch.id,
    });

    expect(response.status).toBe(201);
    const inserted = userRepo.insert.mock.calls[0]?.[0];
    expect(inserted).toMatchObject({
      userName: "manager.two",
      role: "manager",
      branchId: branch.id,
    });
    expect(inserted?.passwordHash).toStartWith("$argon2id$");
  });

  test("requires a branch when creating a manager", async () => {
    const response = await send("POST", "", {
      firstName: "Luis",
      lastName: "Pérez",
      userName: "manager.two",
      password: "long-password-123",
      role: "manager",
    });

    expect(response.status).toBe(400);
    expect(userRepo.insert).not.toHaveBeenCalled();
  });

  test("requires first and last name when creating a user", async () => {
    const response = await send("POST", "", {
      userName: "admin.two",
      password: "long-password-123",
      role: "admin",
      firstName: "  ",
    });

    expect(response.status).toBe(400);
    expect(userRepo.insert).not.toHaveBeenCalled();
  });

  test("answers 409 when the user name is taken", async () => {
    userRepo.insert.mockImplementationOnce(async () => undefined);
    const response = await send("POST", "", {
      firstName: "Luis",
      lastName: "Pérez",
      userName: "admin.two",
      password: "long-password-123",
      role: "admin",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_NAME_CONFLICT" } });
  });

  test("turning a manager into an admin drops their branch", async () => {
    const response = await send("PATCH", `/${profile.id}`, { role: "admin" });

    expect(response.status).toBe(200);
    expect(userRepo.update).toHaveBeenCalledWith(profile.id, { role: "admin", branchId: null });
  });

  test("refuses to modify the super admin", async () => {
    userRepo.findById.mockImplementationOnce(async () => ({
      ...stored,
      role: "super_admin",
      branchId: null,
    }));
    const response = await send("PATCH", `/${profile.id}`, { firstName: "Otro" });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "SUPER_ADMIN_PROTECTED", message: "The super admin cannot be modified here" },
    });
    expect(userRepo.update).not.toHaveBeenCalled();
  });

  test("answers 409 when a rename takes another user's name", async () => {
    userRepo.update.mockImplementationOnce(async () => ({ status: "user_name_taken" }));
    const response = await send("PATCH", `/${profile.id}`, { userName: "taken" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_NAME_CONFLICT" } });
  });

  test("deactivates a user", async () => {
    const response = await send("DELETE", `/${profile.id}`);

    expect(response.status).toBe(200);
    expect(userRepo.update).toHaveBeenCalledWith(profile.id, { active: false });
  });

  test("refuses to deactivate yourself", async () => {
    const response = await send("DELETE", `/${actorId}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "CANNOT_DEACTIVATE_SELF" } });
  });

  test("permanently deletes a deactivated user", async () => {
    userRepo.findById.mockImplementationOnce(async () => ({ ...stored, active: false }));
    const response = await send("DELETE", `/${profile.id}/permanent`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: profile.id } });
    expect(userRepo.deleteWithHistory).toHaveBeenCalledWith(profile.id);
  });

  test("refuses to permanently delete an active user", async () => {
    const response = await send("DELETE", `/${profile.id}/permanent`);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_STILL_ACTIVE" } });
    expect(userRepo.deleteWithHistory).not.toHaveBeenCalled();
  });

  test("rejects an invalid user id when deleting permanently", async () => {
    const response = await send("DELETE", "/not-a-uuid/permanent");

    expect(response.status).toBe(400);
    expect(userRepo.deleteWithHistory).not.toHaveBeenCalled();
  });
});
