import { AppError } from "@/shared/errors/app-error.js";
import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import { CategoriesRepo, type CreateCategoryInput } from "../categories.repo.js";

export async function updateCategoryUseCase(
  categoryId: string,
  input: CreateCategoryInput,
  db: Executor = DB,
) {
  const categoriesRepo = new CategoriesRepo(db);
  if (await categoriesRepo.nameTaken(input.name, categoryId)) {
    throw new AppError(409, "CATEGORY_NAME_CONFLICT", "A category with this name already exists");
  }

  const category = await categoriesRepo.updateCategory(categoryId, input);
  if (!category) throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
  return category;
}
