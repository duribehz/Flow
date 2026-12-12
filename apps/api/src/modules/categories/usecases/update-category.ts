import { Err, Ok, type Result } from "oxide.ts";

import {
  createCategory,
  type Category,
  type InvalidCategoryNameError,
} from "../entities/category.js";
import type { CategoryRepo } from "../interfaces/category-repo.js";
import { CreateCategoryRequest } from "./create-category.js";
import { CategoryNameConflictError, CategoryNotFoundError } from "./errors.js";

export const UpdateCategoryRequest = CreateCategoryRequest.openapi("UpdateCategory");

export type UpdateCategoryRequest = CreateCategoryRequest;

export type UpdateCategoryError =
  | InvalidCategoryNameError
  | CategoryNameConflictError
  | CategoryNotFoundError;

/** Renames a category. */
export async function updateCategoryUseCase(
  categoryId: string,
  data: UpdateCategoryRequest,
  deps: { categoryRepo: CategoryRepo },
): Promise<Result<Category, UpdateCategoryError>> {
  const changes = createCategory(data);
  if (changes.isErr()) return changes;

  const { name } = changes.unwrap();
  if (await deps.categoryRepo.nameTaken(name, categoryId)) {
    return Err(new CategoryNameConflictError());
  }

  const updated = await deps.categoryRepo.update(categoryId, { name });
  return updated ? Ok(updated) : Err(new CategoryNotFoundError());
}
