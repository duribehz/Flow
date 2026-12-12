import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";

export function getSuppliesUseCase(deps: { supplyRepo: SupplyRepo }): Promise<SupplyDetail[]> {
  return deps.supplyRepo.findAll();
}
