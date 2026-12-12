import { z } from "@hono/zod-openapi";
import { Err, type Result } from "oxide.ts";

import { setSupplyInventoryTracking } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import { SupplyNotFoundError } from "./errors.js";
import { findSupplyDetail } from "./common.js";

export const UpdateSupplyInventoryTrackingRequest = z
  .object({ trackInventory: z.boolean() })
  .openapi("UpdateSupplyInventoryTracking");

export type UpdateSupplyInventoryTrackingRequest = z.infer<
  typeof UpdateSupplyInventoryTrackingRequest
>;

export async function updateSupplyInventoryTrackingUseCase(
  supplyId: string,
  trackInventory: boolean,
  deps: { supplyRepo: SupplyRepo },
): Promise<Result<SupplyDetail, SupplyNotFoundError>> {
  const supply = await deps.supplyRepo.findById(supplyId);

  if (!supply) return Err(new SupplyNotFoundError());

  await deps.supplyRepo.save(setSupplyInventoryTracking(supply, trackInventory));
  return findSupplyDetail(deps.supplyRepo, supplyId);
}
