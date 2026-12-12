import { z } from "@hono/zod-openapi";
import { Ok, type Result } from "oxide.ts";

import {
  checkBranchAccess,
  type BranchForbiddenError,
  type BranchViewer,
} from "../../branches/entities/branch.js";
import type { InventoryRepo, InventorySupply, LastReport } from "../interfaces/inventory-repo.js";

export const LastReportsQuery = z.object({ branchId: z.uuid() });

/** Articles as an inventory count shows them. */
export function listInventorySuppliesUseCase(deps: {
  inventoryRepo: InventoryRepo;
}): Promise<InventorySupply[]> {
  return deps.inventoryRepo.findSupplies();
}

/** Each article's last counted stock at a branch, moved by what happened since. */
export async function listLastReportsUseCase(
  branchId: string,
  viewer: BranchViewer,
  deps: { inventoryRepo: InventoryRepo },
): Promise<Result<LastReport[], BranchForbiddenError>> {
  const access = checkBranchAccess(viewer, branchId);
  if (access.isErr()) return access;
  return Ok(await deps.inventoryRepo.findLastReports(branchId));
}
