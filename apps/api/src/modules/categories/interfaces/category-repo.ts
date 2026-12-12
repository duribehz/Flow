import type { Category, NewCategory } from "../entities/category.js";

/** What deleting a category ended in. */
export type DeleteCategoryOutcome =
  | { status: "deleted"; category: Category }
  | { status: "not_found" }
  /** An article was assigned to it while it was being deleted. */
  | { status: "in_use" };

export interface CategoryRepo {
  /** All categories, ordered by name. */
  findAll(): Promise<Category[]>;
  /** Stores a new category. Returns undefined, storing nothing, when the name is taken. */
  insert(category: NewCategory): Promise<Category | undefined>;
  /** Whether another category than `exceptId` already has `name`. */
  nameTaken(name: string, exceptId: string): Promise<boolean>;
  /** Returns undefined when the category does not exist. */
  update(id: string, changes: NewCategory): Promise<Category | undefined>;
  /** How many articles (active or not) are filed under the category. */
  countSupplies(id: string): Promise<number>;
  delete(id: string): Promise<DeleteCategoryOutcome>;
}
