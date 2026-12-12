import { Err, Ok, type Result } from "oxide.ts";

import { createSupplier, type Supplier, type SupplierRuleError } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";
import { CreateSupplierRequest } from "./create-supplier.js";
import { SupplierNameConflictError, SupplierNotFoundError } from "./errors.js";

export const UpdateSupplierRequest = CreateSupplierRequest.openapi("UpdateSupplier");

export type UpdateSupplierRequest = CreateSupplierRequest;

export type UpdateSupplierError =
  | SupplierRuleError
  | SupplierNameConflictError
  | SupplierNotFoundError;

/** Replaces a supplier's name and contact details; omitted contact fields are cleared. */
export async function updateSupplierUseCase(
  supplierId: string,
  data: UpdateSupplierRequest,
  deps: { supplierRepo: SupplierRepo },
): Promise<Result<Supplier, UpdateSupplierError>> {
  const changes = createSupplier(data);
  if (changes.isErr()) return changes;

  if (await deps.supplierRepo.nameTaken(changes.unwrap().name, supplierId)) {
    return Err(new SupplierNameConflictError());
  }

  const updated = await deps.supplierRepo.update(supplierId, changes.unwrap());
  return updated ? Ok(updated) : Err(new SupplierNotFoundError());
}
