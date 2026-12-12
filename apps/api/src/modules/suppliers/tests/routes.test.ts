import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Executor } from "@/infrastructure/database/client.js";
import type { NewSupplier, Supplier } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";

const supplier: Supplier = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Central de Abastos MX",
  phoneNumber: "+52 55 1234 5678",
  email: "ventas@central.example",
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const supplierRepo = {
  findAll: mock(async () => [supplier]),
  findById: mock(async (_id: string): Promise<Supplier | undefined> => supplier),
  insert: mock(async (_supplier: NewSupplier): Promise<Supplier | undefined> => supplier),
  nameTaken: mock(async (_name: string, _exceptId: string) => false),
  update: mock(async (id: string, changes: NewSupplier): Promise<Supplier | undefined> => ({
    id,
    ...changes,
  })),
} satisfies SupplierRepo;

mock.module("../repositories/supplier-repo.js", () => ({
  DrizzleSupplierRepo: function () {
    return supplierRepo;
  },
}));

const { suppliersRouter } = await import("../routers/suppliers.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.use("*", async (ctx, next) => {
    ctx.set("db", {} as Executor);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/suppliers", suppliersRouter);
  configureOpenApi(app);

  return app;
}

beforeEach(() => {
  for (const fn of Object.values(supplierRepo)) fn.mockClear();
});

describe("supplier routes", () => {
  test("lists suppliers", async () => {
    const response = await createTestApp().request("/v1/suppliers");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [supplier] });
  });

  test("gets a supplier by ID", async () => {
    const response = await createTestApp().request(`/v1/suppliers/${supplier.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: supplier });
  });

  test("creates a supplier", async () => {
    const response = await createTestApp().request("/v1/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: supplier.name,
        phoneNumber: supplier.phoneNumber,
        email: supplier.email,
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: supplier });
  });

  test("normalizes creation input", async () => {
    const response = await createTestApp().request("/v1/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `  ${supplier.name}  `,
        phoneNumber: `  ${supplier.phoneNumber}  `,
        email: "  VENTAS@CENTRAL.EXAMPLE  ",
      }),
    });

    expect(response.status).toBe(201);
    expect(supplierRepo.insert).toHaveBeenLastCalledWith({
      name: supplier.name,
      phoneNumber: supplier.phoneNumber,
      email: supplier.email,
    });
  });

  test("rejects an invalid supplier ID", async () => {
    const response = await createTestApp().request("/v1/suppliers/not-a-uuid");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("rejects invalid creation input", async () => {
    const response = await createTestApp().request("/v1/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: supplier.name, email: "invalid-email" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request" },
    });
  });

  test("updates a supplier with normalized input", async () => {
    const response = await createTestApp().request(`/v1/suppliers/${supplier.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "  Nuevo nombre  ", email: " VENTAS@NUEVO.EXAMPLE " }),
    });

    expect(response.status).toBe(200);
    expect(supplierRepo.update).toHaveBeenCalledWith(supplier.id, {
      name: "Nuevo nombre",
      phoneNumber: null,
      email: "ventas@nuevo.example",
    });
  });

  test("rejects an empty supplier name on update", async () => {
    const response = await createTestApp().request(`/v1/suppliers/${supplier.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "  " }),
    });

    expect(response.status).toBe(400);
    expect(supplierRepo.update).not.toHaveBeenCalled();
  });

  test("answers 404 when the supplier does not exist", async () => {
    supplierRepo.findById.mockImplementationOnce(async () => undefined);
    const response = await createTestApp().request(`/v1/suppliers/${supplier.id}`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "SUPPLIER_NOT_FOUND", message: "Supplier not found" },
    });
  });

  test("answers 409 when the name is taken", async () => {
    supplierRepo.insert.mockImplementationOnce(async () => undefined);
    const response = await createTestApp().request("/v1/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: supplier.name }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "SUPPLIER_NAME_CONFLICT" } });
  });

  test("publishes all operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, { get?: unknown; post?: unknown; patch?: unknown }>;
    };

    expect(response.status).toBe(200);
    expect(document.paths["/v1/suppliers/{supplierId}"]?.patch).toBeDefined();
    expect(document.paths["/v1/suppliers"]?.get).toBeDefined();
    expect(document.paths["/v1/suppliers"]?.post).toBeDefined();
    expect(document.paths["/v1/suppliers/{supplierId}"]?.get).toBeDefined();
  });
});
