import type { Category } from "../entities/category.js";
import type { CategoryRepo } from "../interfaces/category-repo.js";

export function getCategoriesUseCase(deps: { categoryRepo: CategoryRepo }): Promise<Category[]> {
  return deps.categoryRepo.findAll();
}
