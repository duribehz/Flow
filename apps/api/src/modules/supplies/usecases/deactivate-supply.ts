import { Err, type Result } from "oxide.ts";

import { deactivateSupply } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import { SupplyNotFoundError } from "./errors.js";
import { findSupplyDetail } from "./common.js";

export async function deactivateSupplyUseCase(
  supplyId: string,
  deps: { supplyRepo: SupplyRepo },
): Promise<Result<SupplyDetail, SupplyNotFoundError>> {
  const supply = await deps.supplyRepo.findById(supplyId);
  if (!supply) return Err(new SupplyNotFoundError());

  await deps.supplyRepo.save(deactivateSupply(supply));
  return findSupplyDetail(deps.supplyRepo, supplyId);
}
