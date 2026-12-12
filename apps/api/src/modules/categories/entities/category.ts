import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 200;

/** A group articles are filed under, e.g. "Aceites". */
export type Category = {
  id: string;
  name: string;
};

export type NewCategory = Pick<Category, "name">;

// Rule: a category has a name of 1 to 200 characters, trimmed.

export class InvalidCategoryNameError extends Error {
  readonly code = "INVALID_CATEGORY_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Category name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export function createCategory(data: NewCategory): Result<NewCategory, InvalidCategoryNameError> {
  const name = data.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    return Err(new InvalidCategoryNameError());
  return Ok({ name });
}
