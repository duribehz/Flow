import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { createSelectSchema } from "drizzle-zod";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleCategoryRepo } from "../repositories/category-repo.js";
import { categories } from "../schema/categories.js";
import { CreateCategoryRequest, createCategoryUseCase } from "../usecases/create-category.js";
import { deleteCategoryUseCase } from "../usecases/delete-category.js";
import { getCategoriesUseCase } from "../usecases/get-categories.js";
import { UpdateCategoryRequest, updateCategoryUseCase } from "../usecases/update-category.js";

const CategoryResponse = createSelectSchema(categories).openapi("Category");

const CategoryIdParams = z.object({
  categoryId: z.uuid().openapi({ param: { name: "categoryId", in: "path" } }),
});

export const categoriesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid request body" } },
        400,
      );
    }
  },
});

categoriesRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getCategories",
    tags: ["Categories"],
    summary: "List categories",
    responses: {
      200: {
        description: "Categories",
        content: { "application/json": { schema: z.object({ data: z.array(CategoryResponse) }) } },
      },
    },
  }),
  async (ctx) => {
    const allCategories = await getCategoriesUseCase(categoryDeps(ctx.get("db")));
    return ctx.json({ data: allCategories }, 200);
  },
);

categoriesRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postCategories",
    tags: ["Categories"],
    summary: "Create a category",
    request: {
      body: {
        required: true,
        content: { "application/json": { schema: CreateCategoryRequest } },
      },
    },
    responses: {
      201: {
        description: "Category created",
        content: { "application/json": { schema: z.object({ data: CategoryResponse }) } },
      },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Category name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createCategoryUseCase(ctx.req.valid("json"), categoryDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 201);
  },
);

categoriesRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{categoryId}",
    operationId: "patchCategoriesCategoryId",
    tags: ["Categories"],
    summary: "Rename a category",
    request: {
      params: CategoryIdParams,
      body: {
        required: true,
        content: { "application/json": { schema: UpdateCategoryRequest } },
      },
    },
    responses: {
      200: {
        description: "Category updated",
        content: { "application/json": { schema: z.object({ data: CategoryResponse }) } },
      },
      400: {
        description: "Invalid request",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Category not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Category name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { categoryId } = ctx.req.valid("param");
    const result = await updateCategoryUseCase(
      categoryId,
      ctx.req.valid("json"),
      categoryDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

categoriesRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{categoryId}",
    operationId: "deleteCategoriesCategoryId",
    tags: ["Categories"],
    summary: "Delete a category that no article uses",
    request: { params: CategoryIdParams },
    responses: {
      200: {
        description: "Category deleted",
        content: { "application/json": { schema: z.object({ data: CategoryResponse }) } },
      },
      404: {
        description: "Category not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Category is used by one or more articles",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { categoryId } = ctx.req.valid("param");
    const result = await deleteCategoryUseCase(categoryId, categoryDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

function categoryDeps(db: Executor) {
  return { categoryRepo: new DrizzleCategoryRepo(db) };
}
