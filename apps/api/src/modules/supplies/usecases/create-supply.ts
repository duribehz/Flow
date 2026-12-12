import { z } from "@hono/zod-openapi";
import { Err, type Result } from "oxide.ts";

import { moneyCentsSchema, storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import { createSupply, type SupplyRuleError } from "../entities/supply.js";
import type { SupplyDetail, SupplyRepo } from "../interfaces/supply-repo.js";
import type { SupplyNotFoundError, SupplyReferenceError } from "./errors.js";
import { checkSupplyReferences, findSupplyDetail } from "./common.js";

export const supplierIdsSchema = z
  .array(z.uuid())
  .min(1)
  .refine((supplierIds) => new Set(supplierIds).size === supplierIds.length, {
    message: "Supplier IDs must be unique",
  });

export const extraUnitsSchema = z
  .array(
    z.object({
      unitId: z.uuid(),
      baseQuantity: storedQuantitySchema
        .min(1)
        .describe("How much one of this unit equals in the base unit, in thousandths."),
    }),
  )
  .max(20)
  .refine((units) => new Set(units.map((unit) => unit.unitId)).size === units.length, {
    message: "Extra units must be unique",
  });

export const CreateSupplyRequest = z
  .object({
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).nullable().optional(),
    unitId: z.uuid(),
    unitCost: moneyCentsSchema.default(0),
    categoryId: z.uuid(),
    supplierIds: supplierIdsSchema,
    extraUnits: extraUnitsSchema.default([]),
    active: z.boolean().default(true),
    trackInventory: z.boolean().default(false),
  })
  .strict()
  .openapi("CreateSupply");

export type CreateSupplyRequest = z.infer<typeof CreateSupplyRequest>;

/** How many generated codes to try before giving up. */
const MAX_CODE_ATTEMPTS = 3;

export class SupplyCodeConflictError extends Error {
  readonly code = "SUPPLY_SKU_CONFLICT";
  readonly kind = "conflict";

  constructor() {
    super("Could not generate a unique supply code");
  }
}

export type CreateSupplyError =
  | SupplyRuleError
  | SupplyReferenceError
  | SupplyCodeConflictError
  | SupplyNotFoundError;

export async function createSupplyUseCase(
  data: CreateSupplyRequest,
  deps: {
    supplyRepo: SupplyRepo;
    /** Gives a new 8-character code for the SKU on each call. */
    generateCode: () => string;
  },
): Promise<Result<SupplyDetail, CreateSupplyError>> {
  const supply = createSupply({
    name: data.name,
    description: data.description ?? null,
    baseUnitId: data.unitId,
    unitCost: data.unitCost,
    categoryId: data.categoryId,
    supplierIds: data.supplierIds,
    extraUnits: data.extraUnits,
    active: data.active,
    trackInventory: data.trackInventory,
  });

  if (supply.isErr()) return supply;

  const references = await checkSupplyReferences(deps.supplyRepo, {
    categoryId: data.categoryId,
    baseUnitId: data.unitId,
    extraUnitIds: data.extraUnits.map((unit) => unit.unitId),
    supplierIds: data.supplierIds,
  });
  if (references.isErr()) return references;

  for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
    const created = await deps.supplyRepo.insert(supply.unwrap(), deps.generateCode());
    if (created) return findSupplyDetail(deps.supplyRepo, created.id);
  }

  return Err(new SupplyCodeConflictError());
}
