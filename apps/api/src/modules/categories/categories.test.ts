import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/shared/errors/error-handler.js";
import { configureOpenApi } from "@/shared/infrastructure/http/openapi.js";
import type { State } from "@/shared/infrastructure/http/state.js";
import type { Category } from "./categories.repo.js";

const category: Category = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Aceites",
};

let receivedInput: unknown;

mock.module("./use-cases/get-categories.usecase.js", () => ({
  async getCategoriesUseCase() {
    return [category];
  },
}));

mock.module("./use-cases/create-category.usecase.js", () => ({
  async createCategoryUseCase(input: unknown) {
    receivedInput = input;
    return category;
  },
}));

const updateCalls: unknown[][] = [];

mock.module("./use-cases/update-category.usecase.js", () => ({
  async updateCategoryUseCase(categoryId: string, input: { name: string }) {
    updateCalls.push([categoryId, input]);
    return { id: categoryId, name: input.name };
  },
}));

const deleteCalls: string[] = [];
const inUseId = "10000000-0000-4000-8000-000000000009";

mock.module("./use-cases/delete-category.usecase.js", () => ({
  async deleteCategoryUseCase(categoryId: string) {
    deleteCalls.push(categoryId);
    if (categoryId === inUseId) {
      const { AppError } = await import("@/shared/errors/app-error.js");
      throw new AppError(409, "CATEGORY_IN_USE", "The category is used by 2 supplies");
    }
    return category;
  },
}));

const { categoriesRouter } = await import("./categories.router.js");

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
    receivedInput = undefined;
    const response = await createTestApp().request("/v1/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `  ${category.name}  ` }),
    });

    expect(response.status).toBe(201);
    expect(receivedInput).toEqual({ name: category.name });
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
    updateCalls.length = 0;
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "  Lácteos  " }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: category.id, name: "Lácteos" } });
    expect(updateCalls).toEqual([[category.id, { name: "Lácteos" }]]);
  });

  test("deletes a category", async () => {
    deleteCalls.length = 0;
    const response = await createTestApp().request(`/v1/categories/${category.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: category });
    expect(deleteCalls).toEqual([category.id]);
  });

  test("refuses to delete a category in use", async () => {
    const response = await createTestApp().request(`/v1/categories/${inUseId}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "CATEGORY_IN_USE",
    );
  });

  test("rejects an invalid category ID on rename", async () => {
    updateCalls.length = 0;
    const response = await createTestApp().request("/v1/categories/not-a-uuid", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Lácteos" }),
    });

    expect(response.status).toBe(400);
    expect(updateCalls).toEqual([]);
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
