import type { Supplier } from "../entities/supplier.js";
import type { SupplierRepo } from "../interfaces/supplier-repo.js";

export function getSuppliersUseCase(deps: { supplierRepo: SupplierRepo }): Promise<Supplier[]> {
  return deps.supplierRepo.findAll();
}
