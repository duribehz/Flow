import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  createCategory,
  type Category,
  type InvalidCategoryNameError,
} from "../entities/category.js";
import type { CategoryRepo } from "../interfaces/category-repo.js";
import { CategoryNameConflictError } from "./errors.js";

export const CreateCategoryRequest = z
  .object({
    name: z.string().trim().min(1).max(200),
  })
  .openapi("CreateCategory");

export type CreateCategoryRequest = z.infer<typeof CreateCategoryRequest>;

export type CreateCategoryError = InvalidCategoryNameError | CategoryNameConflictError;

export async function createCategoryUseCase(
  data: CreateCategoryRequest,
  deps: { categoryRepo: CategoryRepo },
): Promise<Result<Category, CreateCategoryError>> {
  const category = createCategory(data);
  if (category.isErr()) return category;

  const created = await deps.categoryRepo.insert(category.unwrap());
  return created ? Ok(created) : Err(new CategoryNameConflictError());
}
