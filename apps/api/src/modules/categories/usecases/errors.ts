/** Errors more than one category use case returns. */

export class CategoryNotFoundError extends Error {
  readonly code = "CATEGORY_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Category not found");
  }
}

export class CategoryNameConflictError extends Error {
  readonly code = "CATEGORY_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("A category with this name already exists");
  }
}
