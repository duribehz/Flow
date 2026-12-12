import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import { InMemorySupplyRepo } from "./fakes.js";

const UNIT = "10000000-0000-4000-8000-000000000001";
const BOX = "10000000-0000-4000-8000-000000000002";
const CATEGORY = "20000000-0000-4000-8000-000000000001";
const SUPPLIER_A = "40000000-0000-4000-8000-000000000001";
const SUPPLIER_B = "40000000-0000-4000-8000-000000000002";
const SUPPLY = "30000000-0000-4000-8000-000000000001";
const MISSING = "90000000-0000-4000-8000-000000000009";

const createInput = {
  name: "Aceite vegetal",
  description: "Aceite para cocina",
  unitId: UNIT,
  unitCost: 4200,
  categoryId: CATEGORY,
  supplierIds: [SUPPLIER_A, SUPPLIER_B],
  extraUnits: [{ unitId: BOX, baseQuantity: 12_000 }],
  active: true,
  trackInventory: true,
};

const createdResponse = {
  id: SUPPLY,
  sku: expect.stringMatching(/^[0-9A-F]{8}$/),
  name: "Aceite vegetal",
  description: "Aceite para cocina",
  unitCost: 4200,
  active: true,
  trackInventory: true,
  category: { id: CATEGORY, name: CATEGORY },
  unit: { id: UNIT, name: UNIT, symbol: UNIT },
  suppliers: [
    { id: SUPPLIER_A, name: SUPPLIER_A },
    { id: SUPPLIER_B, name: SUPPLIER_B },
  ],
  extraUnits: [{ id: BOX, name: BOX, symbol: BOX, baseQuantity: 12_000 }],
  createdAt: "2026-10-13T10:00:00.000Z",
  updatedAt: "2026-10-13T10:00:00.000Z",
};

let supplyRepo: InMemorySupplyRepo;
const known = {
  categories: [CATEGORY],
  units: [UNIT, BOX],
  suppliers: [SUPPLIER_A, SUPPLIER_B],
};
const testDb = {} as Executor;

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
// A constructor that returns an object makes `new` give back that object.
mock.module("../repositories/supply-repo.js", () => ({
  DrizzleSupplyRepo: function () {
    return supplyRepo;
  },
}));

const { suppliesRouter } = await import("../routers/supplies.js");

beforeEach(() => {
  supplyRepo = new InMemorySupplyRepo(known);
});

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.use("*", async (ctx, next) => {
    ctx.set("db", testDb);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/supplies", suppliesRouter);
  configureOpenApi(app);

  return app;
}

function send(method: string, path: string, body?: unknown) {
  return createTestApp().request(`/v1/supplies${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createSupply(body: unknown = createInput) {
  return send("POST", "", body);
}

describe("supply routes", () => {
  test("creates a supply", async () => {
    const response = await createSupply();

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: createdResponse });
  });

  test("lists supplies", async () => {
    await createSupply();
    const response = await send("GET", "");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [createdResponse] });
  });

  test("rejects a manually sent supply code", async () => {
    const response = await createSupply({ ...createInput, sku: "COC-001" });

    expect(response.status).toBe(400);
    expect(supplyRepo.byId.size).toBe(0);
  });

  test("applies defaults when creating a supply", async () => {
    const { name, unitId, categoryId, supplierIds } = createInput;
    const response = await createSupply({ name, unitId, categoryId, supplierIds });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      data: { unitCost: 0, active: true, trackInventory: false, extraUnits: [] },
    });
  });

  test("rejects invalid input", async () => {
    const response = await createSupply({ ...createInput, unitCost: -1 });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("rejects unit costs outside the safe integer range", async () => {
    const response = await createSupply({
      ...createInput,
      unitCost: Number.MAX_SAFE_INTEGER + 1,
    });

    expect(response.status).toBe(400);
  });

  test("rejects creating a supply without suppliers", async () => {
    const response = await createSupply({ ...createInput, supplierIds: [] });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("answers 404 when a referenced record does not exist", async () => {
    const response = await createSupply({ ...createInput, categoryId: MISSING });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "CATEGORY_NOT_FOUND", message: "Category not found" },
    });
  });

  test("answers 409 when no free code is found", async () => {
    supplyRepo.allSkusTaken = true;
    const response = await createSupply();

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "SUPPLY_SKU_CONFLICT" } });
  });

  test("updates a supply", async () => {
    await createSupply();
    const response = await send("PATCH", `/${SUPPLY}`, { unitId: BOX });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { unit: { id: BOX }, extraUnits: [] },
    });
  });

  test("deactivates a supply", async () => {
    await createSupply();
    const response = await send("DELETE", `/${SUPPLY}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { active: false } });
  });

  test("updates the global inventory tracking flag", async () => {
    await createSupply();
    const response = await send("PUT", `/${SUPPLY}/inventory-tracking`, { trackInventory: false });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { ...createdResponse, trackInventory: false },
    });
  });

  test("replaces a supply's suppliers", async () => {
    await createSupply();
    const response = await send("PUT", `/${SUPPLY}/suppliers`, { supplierIds: [SUPPLIER_B] });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { suppliers: [{ id: SUPPLIER_B, name: SUPPLIER_B }] },
    });
  });

  test("rejects duplicate suppliers when replacing", async () => {
    await createSupply();
    const response = await send("PUT", `/${SUPPLY}/suppliers`, {
      supplierIds: [SUPPLIER_A, SUPPLIER_A],
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("publishes the operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, { get?: unknown; post?: unknown; put?: unknown }>;
    };

    expect(response.status).toBe(200);
    expect(document.paths["/v1/supplies"]?.get).toBeDefined();
    expect(document.paths["/v1/supplies"]?.post).toBeDefined();
    expect(document.paths["/v1/supplies/{supplyId}/suppliers"]?.put).toBeDefined();
  });
});
