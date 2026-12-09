import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema } from "@/shared/infrastructure/http/contracts.js";
import type { State } from "@/shared/infrastructure/http/state.js";
import { categoryDtoSchema } from "./categories.dto.js";
import {
  categoryIdParamsDto,
  createCategoryDtoSchema,
  updateCategoryDtoSchema,
} from "./categories.dto.js";
import { createCategoryUseCase } from "./use-cases/create-category.usecase.js";
import { getCategoriesUseCase } from "./use-cases/get-categories.usecase.js";
import { deleteCategoryUseCase } from "./use-cases/delete-category.usecase.js";
import { updateCategoryUseCase } from "./use-cases/update-category.usecase.js";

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
        content: { "application/json": { schema: z.object({ data: z.array(categoryDtoSchema) }) } },
      },
    },
  }),
  async (ctx) => {
    const categories = await getCategoriesUseCase(ctx.get("db"));
    return ctx.json({ data: categories }, 200);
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
        content: { "application/json": { schema: createCategoryDtoSchema } },
      },
    },
    responses: {
      201: {
        description: "Category created",
        content: { "application/json": { schema: z.object({ data: categoryDtoSchema }) } },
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
    const input = ctx.req.valid("json");
    const category = await createCategoryUseCase(input, ctx.get("db"));
    return ctx.json({ data: category }, 201);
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
      params: categoryIdParamsDto,
      body: {
        required: true,
        content: { "application/json": { schema: updateCategoryDtoSchema } },
      },
    },
    responses: {
      200: {
        description: "Category updated",
        content: { "application/json": { schema: z.object({ data: categoryDtoSchema }) } },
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
    const category = await updateCategoryUseCase(categoryId, ctx.req.valid("json"), ctx.get("db"));
    return ctx.json({ data: category }, 200);
  },
);

categoriesRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{categoryId}",
    operationId: "deleteCategoriesCategoryId",
    tags: ["Categories"],
    summary: "Delete a category that no article uses",
    request: { params: categoryIdParamsDto },
    responses: {
      200: {
        description: "Category deleted",
        content: { "application/json": { schema: z.object({ data: categoryDtoSchema }) } },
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
    const category = await deleteCategoryUseCase(categoryId, ctx.get("db"));
    return ctx.json({ data: category }, 200);
  },
);
