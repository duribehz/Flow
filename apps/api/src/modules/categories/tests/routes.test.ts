import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Category, NewCategory } from "../entities/category.js";
import type { CategoryRepo, DeleteCategoryOutcome } from "../interfaces/category-repo.js";

const category: Category = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Aceites",
};

const inUseId = "10000000-0000-4000-8000-000000000009";

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const categoryRepo = {
  findAll: mock(async () => [category]),
  insert: mock(async (_category: NewCategory): Promise<Category | undefined> => category),
  nameTaken: mock(async (_name: string, _exceptId: string) => false),
  update: mock(async (id: string, changes: NewCategory): Promise<Category | undefined> => ({
    id,
    ...changes,
  })),
  countSupplies: mock(async (id: string) => (id === inUseId ? 2 : 0)),
  delete: mock(async (_id: string): Promise<DeleteCategoryOutcome> => ({
    status: "deleted",
    category,
  })),
} satisfies CategoryRepo;

mock.module("../repositories/category-repo.js", () => ({
  DrizzleCategoryRepo: function () {
    return categoryRepo;
  },
}));

const { categoriesRouter } = await import("../routers/categories.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.onError(errorHandler);
  app.route("/v1/categories", categoriesRouter);
  configureOpenApi(app);

  return app;
}

describe("category routes", () => {
  test("lists categories", async () => {
    const response = await createTestApp().request("/v1/categories");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [category] });
  });

  test("creates a category", async () => {
    const response = await createTestApp().request("/v1/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: category.name }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: category });
  });

  test("trims the category name", async () => {
    const response = await createTestApp().request("/v1/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `  ${category.name}  ` }),
    });

    expect(response.status).toBe(201);
    expect(categoryRepo.insert).toHaveBeenLastCalledWith({ name: category.name });
  });

  test("rejects an empty name", async () => {
    const response = await createTestApp().request("/v1/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "   " }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request body" },
    });
  });

  test("renames a category", async () => {
    categoryRepo.update.mockClear();
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "  Lácteos  " }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: category.id, name: "Lácteos" } });
    expect(categoryRepo.update).toHaveBeenCalledWith(category.id, { name: "Lácteos" });
  });

  test("deletes a category", async () => {
    categoryRepo.delete.mockClear();
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: category });
    expect(categoryRepo.delete).toHaveBeenCalledWith(category.id);
  });

  test("refuses to delete a category in use", async () => {
    const response = await createTestApp().request(`/v1/categories/${inUseId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "CATEGORY_IN_USE", message: "The category is used by 2 supplies" },
    });
    expect(categoryRepo.delete).not.toHaveBeenCalledWith(inUseId);
  });

  test("refuses a name another category has", async () => {
    categoryRepo.nameTaken.mockImplementationOnce(async () => true);
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Lácteos" }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "CATEGORY_NAME_CONFLICT" } });
  });

  test("answers 404 when deleting a category that does not exist", async () => {
    categoryRepo.delete.mockImplementationOnce(async () => ({ status: "not_found" }));
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(404);
  });

  test("answers 409 when an article is assigned while deleting", async () => {
    categoryRepo.delete.mockImplementationOnce(async () => ({ status: "in_use" }));
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "CATEGORY_IN_USE" } });
  });

  test("rejects an invalid category ID on rename", async () => {
    categoryRepo.update.mockClear();
    const response = await createTestApp().request("/v1/categories/not-a-uuid", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Lácteos" }),
    });

    expect(response.status).toBe(400);
    expect(categoryRepo.update).not.toHaveBeenCalled();
  });

  test("publishes list and create operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, { get?: unknown; post?: unknown }>;
    };

    expect(response.status).toBe(200);
    expect(document.paths["/v1/categories"]?.get).toBeDefined();
    expect(document.paths["/v1/categories"]?.post).toBeDefined();
  });
});
