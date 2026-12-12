import { Err, Ok, type Result } from "oxide.ts";

import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import {
  BaseUnitNotFoundError,
  CategoryNotFoundError,
  ExtraUnitsNotFoundError,
  SuppliersNotFoundError,
  SupplyNotFoundError,
  type SupplyReferenceError,
} from "./errors.js";

type References = {
  categoryId?: string;
  baseUnitId?: string;
  extraUnitIds?: string[];
  supplierIds?: readonly string[];
};

/**
 * Checks that the records a supply points to exist; only the references given are checked.
 * One check at a time: the repo may be running inside a transaction.
 */
export async function checkSupplyReferences(
  supplyRepo: SupplyRepo,
  { categoryId, baseUnitId, extraUnitIds, supplierIds }: References,
): Promise<Result<void, SupplyReferenceError>> {
  if (categoryId !== undefined && !(await supplyRepo.categoryExists(categoryId))) {
    return Err(new CategoryNotFoundError());
  }
  if (baseUnitId !== undefined && !(await supplyRepo.activeUnitsExist([baseUnitId]))) {
    return Err(new BaseUnitNotFoundError());
  }
  if (extraUnitIds !== undefined && !(await supplyRepo.activeUnitsExist(extraUnitIds))) {
    return Err(new ExtraUnitsNotFoundError());
  }
  if (supplierIds !== undefined && !(await supplyRepo.suppliersExist(supplierIds))) {
    return Err(new SuppliersNotFoundError());
  }
  return Ok(undefined);
}

export async function findSupplyDetail(
  supplyRepo: SupplyRepo,
  supplyId: string,
): Promise<Result<SupplyDetail, SupplyNotFoundError>> {
  const detail = await supplyRepo.findDetailById(supplyId);
  return detail ? Ok(detail) : Err(new SupplyNotFoundError());
}
