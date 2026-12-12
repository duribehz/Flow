import { z } from "@hono/zod-openapi";
import { Err, type Result } from "oxide.ts";

import { supplierIdsSchema } from "./create-supply.js";
import { updateSupply, type SupplyRuleError } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import { SupplyNotFoundError, type SupplyReferenceError } from "./errors.js";
import { checkSupplyReferences, findSupplyDetail } from "./common.js";

export const ReplaceSupplySuppliersRequest = z
  .object({
    supplierIds: supplierIdsSchema,
  })
  .openapi("ReplaceSupplySuppliers");

export type ReplaceSupplySuppliersRequest = z.infer<typeof ReplaceSupplySuppliersRequest>;

export type ReplaceSupplySuppliersError =
  | SupplyNotFoundError
  | SupplyReferenceError
  | SupplyRuleError;

export async function replaceSupplySuppliersUseCase(
  supplyId: string,
  supplierIds: string[],
  deps: { supplyRepo: SupplyRepo },
): Promise<Result<SupplyDetail, ReplaceSupplySuppliersError>> {
  const supply = await deps.supplyRepo.findById(supplyId);

  if (!supply) return Err(new SupplyNotFoundError());

  const updated = updateSupply(supply, { supplierIds });
  if (updated.isErr()) return updated;

  const references = await checkSupplyReferences(deps.supplyRepo, { supplierIds });
  if (references.isErr()) return references;

  await deps.supplyRepo.save(updated.unwrap());
  return findSupplyDetail(deps.supplyRepo, supplyId);
}
