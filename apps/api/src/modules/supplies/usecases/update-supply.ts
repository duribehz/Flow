import { z } from "@hono/zod-openapi";
import { Err, type Result } from "oxide.ts";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import { extraUnitsSchema, supplierIdsSchema } from "./create-supply.js";
import { updateSupply, type SupplyRuleError } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import { SupplyNotFoundError, type SupplyReferenceError } from "./errors.js";
import { checkSupplyReferences, findSupplyDetail } from "./common.js";

export const UpdateSupplyRequest = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).nullable().optional(),
    unitId: z.uuid().optional(),
    unitCost: moneyCentsSchema.optional(),
    categoryId: z.uuid().optional(),
    supplierIds: supplierIdsSchema.optional(),
    extraUnits: extraUnitsSchema.optional(),
    active: z.boolean().optional(),
    trackInventory: z.boolean().optional(),
  })
  .openapi("UpdateSupply");

export type UpdateSupplyRequest = z.infer<typeof UpdateSupplyRequest>;

export type UpdateSupplyError = SupplyNotFoundError | SupplyReferenceError | SupplyRuleError;

export async function updateSupplyUseCase(
  supplyId: string,
  data: UpdateSupplyRequest,
  deps: { supplyRepo: SupplyRepo },
): Promise<Result<SupplyDetail, UpdateSupplyError>> {
  const supply = await deps.supplyRepo.findById(supplyId);

  if (!supply) return Err(new SupplyNotFoundError());

  const references = await checkSupplyReferences(deps.supplyRepo, {
    categoryId: data.categoryId,
    baseUnitId: data.unitId,
    extraUnitIds: data.extraUnits?.map((unit) => unit.unitId),
    supplierIds: data.supplierIds,
  });
  if (references.isErr()) return references;

  const { unitId, ...fields } = data;
  const updated = updateSupply(supply, { ...fields, baseUnitId: unitId });
  if (updated.isErr()) return updated;

  await deps.supplyRepo.save(updated.unwrap());
  return findSupplyDetail(deps.supplyRepo, supplyId);
}
