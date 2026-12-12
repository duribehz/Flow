import type { Unit } from "../entities/unit.js";
import type { UnitRepo } from "../interfaces/unit-repo.js";

export function getUnitsUseCase(deps: { unitRepo: UnitRepo }): Promise<Unit[]> {
  return deps.unitRepo.findAll();
}
