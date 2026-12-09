import { and, eq } from "drizzle-orm";

import { AppError } from "@/shared/errors/app-error.js";
import { toBaseQuantity } from "@/shared/domain/quantities.js";
import type { Executor } from "@/shared/infrastructure/database/client.js";
import { supplies, supplyUnits } from "./supplies.schema.js";

/** The unit a line was captured in; null fields mean the article's base unit. */
export type EntryUnit = { entryUnitId: string | null; entryUnitBaseQuantity: number | null };

export const BASE_ENTRY_UNIT: EntryUnit = { entryUnitId: null, entryUnitBaseQuantity: null };

/**
 * Resolves the unit a quantity was captured in for an article. No unit, or the article's base
 * unit, means the base unit. Any other unit must be one of the article's extra units.
 */
export async function resolveEntryUnit(
  conn: Executor,
  supplyId: string,
  unitId: string | null | undefined,
): Promise<EntryUnit> {
  if (!unitId) return BASE_ENTRY_UNIT;

  const [supply] = await conn
    .select({ unitId: supplies.unitId })
    .from(supplies)
    .where(eq(supplies.id, supplyId));
  if (!supply) throw new AppError(404, "SUPPLY_NOT_FOUND", "Supply not found");
  if (supply.unitId === unitId) return BASE_ENTRY_UNIT;

  const [extra] = await conn
    .select({ baseQuantity: supplyUnits.baseQuantity })
    .from(supplyUnits)
    .where(and(eq(supplyUnits.supplyId, supplyId), eq(supplyUnits.unitId, unitId)));
  if (!extra) {
    throw new AppError(400, "UNIT_NOT_AVAILABLE", "The article cannot be captured in that unit");
  }
  return { entryUnitId: unitId, entryUnitBaseQuantity: extra.baseQuantity };
}

/** Converts a quantity captured in `entry` into the article's base unit. */
export function quantityInBase(quantity: number, entry: EntryUnit) {
  return entry.entryUnitBaseQuantity === null
    ? quantity
    : toBaseQuantity(quantity, entry.entryUnitBaseQuantity);
}
