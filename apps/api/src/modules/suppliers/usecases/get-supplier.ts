import { Err, Ok, type Result } from "oxide.ts";

import type { Supplier } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";
import { SupplierNotFoundError } from "./errors.js";

export async function getSupplierUseCase(
  supplierId: string,
  deps: { supplierRepo: SupplierRepo },
): Promise<Result<Supplier, SupplierNotFoundError>> {
  const supplier = await deps.supplierRepo.findById(supplierId);
  return supplier ? Ok(supplier) : Err(new SupplierNotFoundError());
}
