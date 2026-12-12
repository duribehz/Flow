import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Executor } from "@/infrastructure/database/client.js";
import type { Branch, NewBranch } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";

const branches: [Branch, Branch] = [
  { id: "10000000-0000-4000-8000-000000000001", name: "Sucursal Centro" },
  { id: "10000000-0000-4000-8000-000000000002", name: "Sucursal Norte" },
];

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const branchRepo = {
  findAll: mock(async () => branches),
  findById: mock(async (id: string) => branches.find((branch) => branch.id === id)),
  upsert: mock(async (_branch: NewBranch) => branches[0]),
} satisfies BranchRepo;

mock.module("../repositories/branch-repo.js", () => ({
  DrizzleBranchRepo: function () {
    return branchRepo;
  },
}));

const { branchesRouter } = await import("../routers/branches.js");

function createTestApp(
  viewer: { role: "admin" | "manager"; branchId: string | null } = {
    role: "admin",
    branchId: null,
  },
) {
  const app = new OpenAPIHono<State>();

  app.use("*", async (ctx, next) => {
    ctx.set("db", {} as Executor);
    ctx.set("userRole", viewer.role);
    ctx.set("branchId", viewer.branchId);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/branches", branchesRouter);
  configureOpenApi(app);

  return app;
}

beforeEach(() => {
  for (const fn of Object.values(branchRepo)) fn.mockClear();
});

describe("branch routes", () => {
  test("lists branches", async () => {
    const app = createTestApp();
    const response = await app.request("/v1/branches");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: branches });
    expect(branchRepo.findAll).toHaveBeenCalledTimes(1);
  });

  test("creates a branch", async () => {
    const app = createTestApp();
    const response = await app.request("/v1/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Sucursal Centro" }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: branches[0] });
    expect(branchRepo.upsert).toHaveBeenCalledWith({ name: "Sucursal Centro" });
  });

  test("rejects an empty name with a validation error", async () => {
    const app = createTestApp();
    const response = await app.request("/v1/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
    expect(branchRepo.upsert).not.toHaveBeenCalled();
  });

  test("gets a branch by ID", async () => {
    const app = createTestApp();
    const response = await app.request(`/v1/branches/${branches[0].id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: branches[0] });
    expect(branchRepo.findById).toHaveBeenCalledTimes(1);
  });

  test("returns 404 when the branch does not exist", async () => {
    const app = createTestApp();
    const response = await app.request("/v1/branches/00000000-0000-4000-8000-000000000000");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "BRANCH_NOT_FOUND", message: "Branch not found" },
    });
  });

  test("rejects an invalid branch id with a validation error", async () => {
    const app = createTestApp();
    const response = await app.request("/v1/branches/not-a-uuid");

    expect(response.status).toBe(400);
    expect(branchRepo.findById).not.toHaveBeenCalled();
  });

  test("lists only the manager's own branch", async () => {
    const app = createTestApp({ role: "manager", branchId: branches[1].id });
    const response = await app.request("/v1/branches");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [branches[1]] });
    expect(branchRepo.findAll).not.toHaveBeenCalled();
  });

  test("lists nothing for a manager without a branch", async () => {
    const app = createTestApp({ role: "manager", branchId: null });
    const response = await app.request("/v1/branches");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [] });
  });

  test("hides other branches from a manager", async () => {
    const app = createTestApp({ role: "manager", branchId: branches[1].id });
    const response = await app.request(`/v1/branches/${branches[0].id}`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "BRANCH_ACCESS_DENIED", message: "Branch not found" },
    });
    expect(branchRepo.findById).not.toHaveBeenCalled();
  });
});
