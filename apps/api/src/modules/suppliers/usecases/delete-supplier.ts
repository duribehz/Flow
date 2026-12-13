import { Err, Ok, type Result } from "oxide.ts";

import type { Supplier } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";
import { SupplierNotFoundError } from "./errors.js";

export class SupplierInUseError extends Error {
  readonly code = "SUPPLIER_IN_USE";
  readonly kind = "conflict";
  constructor() {
    super("The supplier has purchase orders or replenishment requests");
  }
}

export type DeleteSupplierError = SupplierInUseError | SupplierNotFoundError;

/**
 * Deletes a supplier that no purchase order or replenishment request names. Its links to
 * articles go with it.
 */
export async function deleteSupplierUseCase(
  supplierId: string,
  deps: { supplierRepo: SupplierRepo },
): Promise<Result<Supplier, DeleteSupplierError>> {
  if ((await deps.supplierRepo.countUses(supplierId)) > 0) return Err(new SupplierInUseError());

  const outcome = await deps.supplierRepo.delete(supplierId);
  switch (outcome.status) {
    case "deleted":
      return Ok(outcome.supplier);
    case "not_found":
      return Err(new SupplierNotFoundError());
    case "in_use":
      return Err(new SupplierInUseError());
  }
}
