import { Err, Ok, type Result } from "oxide.ts";

import type { Category } from "../entities/category.js";
import type { CategoryRepo } from "../interfaces/category-repo.js";
import { CategoryNotFoundError } from "./errors.js";

export class CategoryInUseError extends Error {
  readonly code = "CATEGORY_IN_USE";
  readonly kind = "conflict";
  /** `supplyCount` is unknown when an article was assigned while deleting. */
  constructor(supplyCount?: number) {
    super(
      supplyCount === undefined
        ? "The category is used by one or more supplies"
        : `The category is used by ${supplyCount} supplies`,
    );
  }
}

export type DeleteCategoryError = CategoryInUseError | CategoryNotFoundError;

/** Deletes a category, but only when no article (active or not) uses it. */
export async function deleteCategoryUseCase(
  categoryId: string,
  deps: { categoryRepo: CategoryRepo },
): Promise<Result<Category, DeleteCategoryError>> {
  const supplyCount = await deps.categoryRepo.countSupplies(categoryId);
  if (supplyCount > 0) return Err(new CategoryInUseError(supplyCount));

  const outcome = await deps.categoryRepo.delete(categoryId);
  switch (outcome.status) {
    case "deleted":
      return Ok(outcome.category);
    case "not_found":
      return Err(new CategoryNotFoundError());
    case "in_use":
      return Err(new CategoryInUseError());
  }
}
