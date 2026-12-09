import { AppError } from "@/shared/errors/app-error.js";
import { DB, type Executor } from "@/shared/infrastructure/database/client.js";
import type { CreateSupplyInput } from "../supplies.dto.js";
import { SuppliesRepo } from "../supplies.repo.js";
import { validateSupplierIds } from "../validate-supplier-ids.js";
import { generateShortCode, MAX_SHORT_CODE_ATTEMPTS } from "@/shared/domain/short-code.js";

export async function createSupplyUseCase(input: CreateSupplyInput, db: Executor = DB) {
  validateSupplierIds(input.supplierIds);

  const suppliesRepo = new SuppliesRepo(db);
  const [categoryExists, activeUnitExists, suppliersExist, extraUnitsExist] = await Promise.all([
    suppliesRepo.categoryExists(input.categoryId),
    suppliesRepo.activeUnitExists(input.unitId),
    suppliesRepo.suppliersExist(input.supplierIds),
    suppliesRepo.activeUnitsExist(input.extraUnits.map((unit) => unit.unitId)),
  ]);

  if (!categoryExists) {
    throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  if (!activeUnitExists) {
    throw new AppError(404, "UNIT_NOT_FOUND", "Active unit not found");
  }

  if (!extraUnitsExist) {
    throw new AppError(404, "UNIT_NOT_FOUND", "One or more extra units were not found");
  }

  if (!suppliersExist) {
    throw new AppError(404, "SUPPLIER_NOT_FOUND", "One or more suppliers were not found");
  }

  for (let attempt = 0; attempt < MAX_SHORT_CODE_ATTEMPTS; attempt++) {
    const supply = await suppliesRepo.createSupply({ ...input, sku: generateShortCode() });
    if (supply) return supply;
  }

  throw new AppError(409, "SUPPLY_SKU_CONFLICT", "Could not generate a unique supply code");
}
