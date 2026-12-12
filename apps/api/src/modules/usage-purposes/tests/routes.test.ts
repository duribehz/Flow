import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type {
  NewUsagePurpose,
  UsagePurpose,
  UsagePurposeChanges,
} from "../entities/usage-purpose.js";
import type {
  UpdateUsagePurposeOutcome,
  UsagePurposeRepo,
} from "../interfaces/usage-purpose-repo.js";

const usagePurpose: UsagePurpose = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Consumo interno",
  description: "Uso dentro de la sucursal",
  active: true,
  createdAt: new Date("2026-10-24T10:00:00.000Z"),
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const usagePurposeRepo = {
  findAll: mock(async (_filters: { active?: boolean }) => [usagePurpose]),
  findById: mock(async (_id: string): Promise<UsagePurpose | undefined> => usagePurpose),
  insert: mock(
    async (_usagePurpose: NewUsagePurpose): Promise<UsagePurpose | undefined> => usagePurpose,
  ),
  update: mock(
    async (_id: string, changes: UsagePurposeChanges): Promise<UpdateUsagePurposeOutcome> => ({
      status: "updated",
      usagePurpose: { ...usagePurpose, ...changes },
    }),
  ),
} satisfies UsagePurposeRepo;

mock.module("../repositories/usage-purpose-repo.js", () => ({
  DrizzleUsagePurposeRepo: function () {
    return usagePurposeRepo;
  },
}));

const { usagePurposesRouter } = await import("../routers/usage-purposes.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.use("*", async (ctx, next) => {
    ctx.set("db", {} as Executor);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/usage-purposes", usagePurposesRouter);
  configureOpenApi(app);

  return app;
}

const usagePurposeResponse = {
  ...usagePurpose,
  createdAt: "2026-10-24T10:00:00.000Z",
};

beforeEach(() => {
  for (const fn of Object.values(usagePurposeRepo)) fn.mockClear();
});

describe("usage purpose routes", () => {
  test("lists usage purposes", async () => {
    const response = await createTestApp().request("/v1/usage-purposes");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [usagePurposeResponse] });
    expect(usagePurposeRepo.findAll).toHaveBeenCalledWith({});
  });

  test("filters usage purposes by active status", async () => {
    const response = await createTestApp().request("/v1/usage-purposes?active=false");

    expect(response.status).toBe(200);
    expect(usagePurposeRepo.findAll).toHaveBeenCalledWith({ active: false });
  });

  test("rejects an invalid active filter", async () => {
    const response = await createTestApp().request("/v1/usage-purposes?active=1");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
    expect(usagePurposeRepo.findAll).not.toHaveBeenCalled();
  });

  test("gets a usage purpose by ID", async () => {
    const response = await createTestApp().request(`/v1/usage-purposes/${usagePurpose.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: usagePurposeResponse });
    expect(usagePurposeRepo.findById).toHaveBeenCalledWith(usagePurpose.id);
  });

  test("rejects an invalid usage purpose ID", async () => {
    const response = await createTestApp().request("/v1/usage-purposes/not-a-uuid");

    expect(response.status).toBe(400);
    expect(usagePurposeRepo.findById).not.toHaveBeenCalled();
  });

  test("returns 404 when a usage purpose does not exist", async () => {
    usagePurposeRepo.findById.mockImplementationOnce(async () => undefined);

    const response = await createTestApp().request(`/v1/usage-purposes/${usagePurpose.id}`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "USAGE_PURPOSE_NOT_FOUND", message: "Usage purpose not found" },
    });
  });

  test("creates a usage purpose with normalized defaults", async () => {
    const response = await createTestApp().request("/v1/usage-purposes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "  Consumo interno  ",
        description: "  Uso dentro de la sucursal  ",
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: usagePurposeResponse });
    expect(usagePurposeRepo.insert).toHaveBeenCalledWith({
      name: "Consumo interno",
      description: "Uso dentro de la sucursal",
      active: true,
    });
  });

  test("rejects invalid creation input", async () => {
    const response = await createTestApp().request("/v1/usage-purposes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "   " }),
    });

    expect(response.status).toBe(400);
    expect(usagePurposeRepo.insert).not.toHaveBeenCalled();
  });

  test("returns 409 when the create name conflicts", async () => {
    usagePurposeRepo.insert.mockImplementationOnce(async () => undefined);

    const response = await createTestApp().request("/v1/usage-purposes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: usagePurpose.name }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "USAGE_PURPOSE_NAME_CONFLICT",
        message: "A usage purpose with this name already exists",
      },
    });
  });

  test("edits a usage purpose", async () => {
    const response = await createTestApp().request(`/v1/usage-purposes/${usagePurpose.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "  Venta directa  ", description: null, active: false }),
    });

    expect(response.status).toBe(200);
    expect(usagePurposeRepo.update).toHaveBeenCalledWith(usagePurpose.id, {
      name: "Venta directa",
      description: null,
      active: false,
    });
    expect(await response.json()).toEqual({
      data: {
        ...usagePurposeResponse,
        name: "Venta directa",
        description: null,
        active: false,
      },
    });
  });

  test("rejects an empty edit", async () => {
    const response = await createTestApp().request(`/v1/usage-purposes/${usagePurpose.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(response.status).toBe(400);
    expect(usagePurposeRepo.update).not.toHaveBeenCalled();
  });

  test("returns 404 when editing a missing usage purpose", async () => {
    usagePurposeRepo.update.mockImplementationOnce(async () => ({ status: "not_found" }));

    const response = await createTestApp().request(`/v1/usage-purposes/${usagePurpose.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: false }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "USAGE_PURPOSE_NOT_FOUND", message: "Usage purpose not found" },
    });
  });

  test("returns 409 when the edited name conflicts", async () => {
    usagePurposeRepo.update.mockImplementationOnce(async () => ({ status: "name_taken" }));

    const response = await createTestApp().request(`/v1/usage-purposes/${usagePurpose.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Otro uso" }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "USAGE_PURPOSE_NAME_CONFLICT",
        message: "A usage purpose with this name already exists",
      },
    });
  });

  test("publishes all operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<
        string,
        {
          get?: { operationId?: string };
          post?: { operationId?: string };
          patch?: { operationId?: string };
        }
      >;
    };

    expect(response.status).toBe(200);
    expect(document.paths["/v1/usage-purposes"]?.get?.operationId).toBe("getUsagePurposes");
    expect(document.paths["/v1/usage-purposes"]?.post?.operationId).toBe("postUsagePurposes");
    expect(document.paths["/v1/usage-purposes/{usagePurposeId}"]?.get?.operationId).toBe(
      "getUsagePurposesUsagePurposeId",
    );
    expect(document.paths["/v1/usage-purposes/{usagePurposeId}"]?.patch?.operationId).toBe(
      "patchUsagePurposesUsagePurposeId",
    );
  });
});
