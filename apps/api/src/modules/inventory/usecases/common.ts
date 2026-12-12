import { Err, Ok, type Result } from "oxide.ts";

import {
  checkBranchAccess,
  seesAllBranches,
  type BranchForbiddenError,
  type BranchViewer,
} from "../../branches/entities/branch.js";
import {
  InventoryCountNotFoundError,
  type InventoryCountDetail,
} from "../entities/inventory-count.js";
import type { InventoryRepo } from "../interfaces/inventory-repo.js";

/** The count, when it exists and the viewer may work with its branch. */
export async function findAccessibleCount(
  inventoryRepo: InventoryRepo,
  countId: string,
  viewer: BranchViewer,
): Promise<Result<InventoryCountDetail, InventoryCountNotFoundError | BranchForbiddenError>> {
  const count = await inventoryRepo.findCount(countId);
  if (!count) return Err(new InventoryCountNotFoundError());
  const access = checkBranchAccess(viewer, count.branchId);
  return access.isErr() ? access : Ok(count);
}

/** A manager only sees their own branch's days and counts, whatever filter they ask for. */
export function scopedBranchId(viewer: BranchViewer, requested: string | undefined) {
  return seesAllBranches(viewer) ? requested : (viewer.branchId ?? undefined);
}
