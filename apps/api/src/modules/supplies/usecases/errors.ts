/** Errors more than one supply use case returns. */

export class SupplyNotFoundError extends Error {
  readonly code = "SUPPLY_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Supply not found");
  }
}

export class CategoryNotFoundError extends Error {
  readonly code = "CATEGORY_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Category not found");
  }
}

export class BaseUnitNotFoundError extends Error {
  readonly code = "UNIT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Active unit not found");
  }
}

export class ExtraUnitsNotFoundError extends Error {
  readonly code = "UNIT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("One or more extra units were not found");
  }
}

export class SuppliersNotFoundError extends Error {
  readonly code = "SUPPLIER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("One or more suppliers were not found");
  }
}

export type SupplyReferenceError =
  | CategoryNotFoundError
  | BaseUnitNotFoundError
  | ExtraUnitsNotFoundError
  | SuppliersNotFoundError;
