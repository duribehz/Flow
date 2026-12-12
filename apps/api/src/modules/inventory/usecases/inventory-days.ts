import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  checkBranchAccess,
  type BranchForbiddenError,
  type BranchViewer,
} from "../../branches/entities/branch.js";
import {
  INVENTORY_DAY_STATUSES,
  InventoryDayNotFoundError,
  type InventoryDay,
} from "../entities/inventory-day.js";
import type { InventoryRepo, OpenDayError } from "../interfaces/inventory-repo.js";
import { scopedBranchId } from "./common.js";

export const OpenInventoryDayRequest = z
  .object({
    branchId: z.uuid(),
    businessDate: z.iso.date(),
    notes: z.string().trim().min(1).max(1000).nullable().optional(),
  })
  .openapi("CreateInventoryDay");

export const ListInventoryDaysQuery = z.object({
  branchId: z.uuid().optional(),
  businessDate: z.iso.date().optional(),
  status: z.enum(INVENTORY_DAY_STATUSES).optional(),
});

type Deps = { inventoryRepo: InventoryRepo };

/** Opens the branch's day, or answers with it when it is already open. */
export async function openInventoryDayUseCase(
  actorId: string,
  data: z.infer<typeof OpenInventoryDayRequest>,
  viewer: BranchViewer,
  deps: Deps,
): Promise<Result<{ day: InventoryDay; created: boolean }, OpenDayError | BranchForbiddenError>> {
  const access = checkBranchAccess(viewer, data.branchId);
  if (access.isErr()) return access;
  return deps.inventoryRepo.openDay(actorId, data);
}

export function listInventoryDaysUseCase(
  query: z.infer<typeof ListInventoryDaysQuery>,
  viewer: BranchViewer,
  deps: Deps,
): Promise<InventoryDay[]> {
  return deps.inventoryRepo.findDays({
    ...query,
    branchId: scopedBranchId(viewer, query.branchId),
  });
}

export async function getInventoryDayUseCase(
  dayId: string,
  viewer: BranchViewer,
  deps: Deps,
): Promise<Result<InventoryDay, InventoryDayNotFoundError | BranchForbiddenError>> {
  const day = await deps.inventoryRepo.findDay(dayId);
  if (!day) return Err(new InventoryDayNotFoundError());
  const access = checkBranchAccess(viewer, day.branchId);
  return access.isErr() ? access : Ok(day);
}
