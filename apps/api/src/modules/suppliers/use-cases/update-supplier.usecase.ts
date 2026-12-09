import { AppError } from "@/shared/errors/app-error.js";
import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import { SuppliersRepo, type CreateSupplierInput } from "../suppliers.repo.js";

/** Replaces a supplier's name and contact details; omitted contact fields are cleared. */
export async function updateSupplierUseCase(
  supplierId: string,
  input: CreateSupplierInput,
  db: Executor = DB,
) {
  const suppliersRepo = new SuppliersRepo(db);
  if (await suppliersRepo.nameTaken(input.name, supplierId)) {
    throw new AppError(409, "SUPPLIER_NAME_CONFLICT", "A supplier with this name already exists");
  }

  const supplier = await suppliersRepo.updateSupplier(supplierId, {
    name: input.name,
    phoneNumber: input.phoneNumber ?? null,
    email: input.email ?? null,
  });
  if (!supplier) throw new AppError(404, "SUPPLIER_NOT_FOUND", "Supplier not found");
  return supplier;
}
