import { AppError } from "@/shared/errors/app-error.js";
import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import { CategoriesRepo } from "../categories.repo.js";

/** Deletes a category, but only when no article (active or not) uses it. */
export async function deleteCategoryUseCase(categoryId: string, db: Executor = DB) {
  const categoriesRepo = new CategoriesRepo(db);
  const supplyCount = await categoriesRepo.countSupplies(categoryId);
  if (supplyCount > 0) {
    throw new AppError(409, "CATEGORY_IN_USE", `The category is used by ${supplyCount} supplies`);
  }

  try {
    const category = await categoriesRepo.deleteCategory(categoryId);
    if (!category) throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
    return category;
  } catch (error) {
    // An article may have been assigned to it in the meantime.
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
      throw new AppError(409, "CATEGORY_IN_USE", "The category is used by one or more supplies");
    }
    throw error;
  }
}
