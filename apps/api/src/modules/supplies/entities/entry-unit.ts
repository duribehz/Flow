import { Err, Ok, type Result } from "oxide.ts";

import { toBaseQuantity } from "./quantities.js";

/** The unit a line was captured in; null fields mean the article's base unit. */
export type EntryUnit = { entryUnitId: string | null; entryUnitBaseQuantity: number | null };

export const BASE_ENTRY_UNIT: EntryUnit = { entryUnitId: null, entryUnitBaseQuantity: null };

/** The units an article can be captured in: its base unit plus its extra units. */
export type CaptureUnits = {
  baseUnitId: string;
  extraUnits: readonly { unitId: string; baseQuantity: number }[];
};

export class UnitNotAvailableError extends Error {
  readonly code = "UNIT_NOT_AVAILABLE";
  readonly kind = "invalid";

  constructor() {
    super("The article cannot be captured in that unit");
  }
}

/**
 * Which unit a quantity was captured in. No unit, or the article's base unit, means the base
 * unit. Any other unit must be one of the article's extra units.
 */
export function entryUnitFor(
  units: CaptureUnits,
  unitId: string | null | undefined,
): Result<EntryUnit, UnitNotAvailableError> {
  if (!unitId || unitId === units.baseUnitId) return Ok(BASE_ENTRY_UNIT);

  const extra = units.extraUnits.find((unit) => unit.unitId === unitId);
  if (!extra) return Err(new UnitNotAvailableError());
  return Ok({ entryUnitId: unitId, entryUnitBaseQuantity: extra.baseQuantity });
}

/** Converts a quantity captured in `entry` (in thousandths) into the article's base unit. */
export function quantityInBase(quantity: number, entry: EntryUnit) {
  return entry.entryUnitBaseQuantity === null
    ? quantity
    : toBaseQuantity(quantity, entry.entryUnitBaseQuantity);
}
