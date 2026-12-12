import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { createUnit, type Unit, type UnitRuleError } from "../entities/unit.js";
import type { UnitRepo } from "../interfaces/unit-repo.js";

export const CreateUnitRequest = z
  .object({
    name: z.string().trim().min(1).max(100),
    symbol: z.string().trim().min(1).max(20),
    active: z.boolean().default(true),
  })
  .openapi("CreateUnit");

export type CreateUnitRequest = z.infer<typeof CreateUnitRequest>;

export class UnitConflictError extends Error {
  readonly code = "UNIT_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("A unit with this name or symbol already exists");
  }
}

export type CreateUnitError = UnitRuleError | UnitConflictError;

export async function createUnitUseCase(
  data: CreateUnitRequest,
  deps: { unitRepo: UnitRepo },
): Promise<Result<Unit, CreateUnitError>> {
  const unit = createUnit(data);
  if (unit.isErr()) return unit;

  const created = await deps.unitRepo.insert(unit.unwrap());
  return created ? Ok(created) : Err(new UnitConflictError());
}
