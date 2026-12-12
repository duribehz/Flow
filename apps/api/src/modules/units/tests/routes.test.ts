import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { NewUnit, Unit } from "../entities/unit.js";
import type { UnitRepo } from "../interfaces/unit-repo.js";

const unit: Unit = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Kilogramo",
  symbol: "kg",
  active: true,
  createdAt: new Date("2026-10-13T10:00:00.000Z"),
  updatedAt: new Date("2026-10-13T10:00:00.000Z"),
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const unitRepo = {
  findAll: mock(async () => [unit]),
  findById: mock(async (_id: string): Promise<Unit | undefined> => unit),
  insert: mock(async (_input: NewUnit): Promise<Unit | undefined> => unit),
} satisfies UnitRepo;

mock.module("../repositories/unit-repo.js", () => ({
  DrizzleUnitRepo: function () {
    return unitRepo;
  },
}));

const { unitsRouter } = await import("../routers/units.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.onError(errorHandler);
  app.route("/v1/units", unitsRouter);
  configureOpenApi(app);

  return app;
}

const unitResponse = {
  ...unit,
  createdAt: "2026-10-13T10:00:00.000Z",
  updatedAt: "2026-10-13T10:00:00.000Z",
};

describe("unit routes", () => {
  test("lists units", async () => {
    const response = await createTestApp().request("/v1/units");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [unitResponse] });
  });

  test("gets a unit by ID", async () => {
    const response = await createTestApp().request(`/v1/units/${unit.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: unitResponse });
  });

  test("creates a unit", async () => {
    const response = await createTestApp().request("/v1/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: unit.name, symbol: unit.symbol }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: unitResponse });
  });

  test("normalizes input and defaults active to true", async () => {
    const response = await createTestApp().request("/v1/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `  ${unit.name}  `, symbol: `  ${unit.symbol}  ` }),
    });

    expect(response.status).toBe(201);
    expect(unitRepo.insert).toHaveBeenLastCalledWith({
      name: unit.name,
      symbol: unit.symbol,
      active: true,
    });
  });

  test("answers 404 when the unit does not exist", async () => {
    unitRepo.findById.mockImplementationOnce(async () => undefined);
    const response = await createTestApp().request(`/v1/units/${unit.id}`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "UNIT_NOT_FOUND", message: "Unit not found" },
    });
  });

  test("answers 409 when the name or symbol is taken", async () => {
    unitRepo.insert.mockImplementationOnce(async () => undefined);
    const response = await createTestApp().request("/v1/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: unit.name, symbol: unit.symbol }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "UNIT_CONFLICT" } });
  });

  test("rejects an invalid unit ID", async () => {
    const response = await createTestApp().request("/v1/units/not-a-uuid");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("rejects invalid creation input", async () => {
    const response = await createTestApp().request("/v1/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "", symbol: "" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("publishes all operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, { get?: unknown; post?: unknown }>;
    };

    expect(response.status).toBe(200);
    expect(document.paths["/v1/units"]?.get).toBeDefined();
    expect(document.paths["/v1/units"]?.post).toBeDefined();
    expect(document.paths["/v1/units/{unitId}"]?.get).toBeDefined();
  });
});
