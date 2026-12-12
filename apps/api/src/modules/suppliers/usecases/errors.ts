/** Errors more than one supplier use case returns. */

export class SupplierNotFoundError extends Error {
  readonly code = "SUPPLIER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Supplier not found");
  }
}

export class SupplierNameConflictError extends Error {
  readonly code = "SUPPLIER_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("A supplier with this name already exists");
  }
}
