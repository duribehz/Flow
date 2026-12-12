import { Err, Ok, type Result } from "oxide.ts";

import type { Unit } from "../entities/unit.js";
import type { UnitRepo } from "../interfaces/unit-repo.js";

export class UnitNotFoundError extends Error {
  readonly code = "UNIT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Unit not found");
  }
}

export async function getUnitUseCase(
  unitId: string,
  deps: { unitRepo: UnitRepo },
): Promise<Result<Unit, UnitNotFoundError>> {
  const unit = await deps.unitRepo.findById(unitId);
  return unit ? Ok(unit) : Err(new UnitNotFoundError());
}
