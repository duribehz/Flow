import type { Supply } from "@/api/generated/models";
import { formatStoredQuantity, storedQuantityToInput } from "./operational-format";

/** Base-unit thousandths per one base unit. */
export const BASE_UNIT_QUANTITY = 1000;

/**
 * A unit an article can be captured in. `baseQuantity` is what one of it equals in the
 * article's base unit, in thousandths; the base unit itself is 1000.
 */
export type UnitOption = {
  id: string;
  name: string;
  symbol: string;
  baseQuantity: number;
  isBase: boolean;
};

type SupplyUnits = Pick<Supply, "unit" | "extraUnits">;

/** The base unit first, then the article's extra units. */
export function supplyUnitOptions(supply: SupplyUnits | undefined): UnitOption[] {
  if (!supply) return [];
  return [
    { ...supply.unit, baseQuantity: BASE_UNIT_QUANTITY, isBase: true },
    ...supply.extraUnits.map((unit) => ({ ...unit, isBase: false })),
  ];
}

/** Converts a base-unit quantity into `unit`, both in thousandths, rounded to thousandths. */
export function fromBaseQuantity(baseQuantity: number, unitBaseQuantity: number) {
  return Math.round((baseQuantity * BASE_UNIT_QUANTITY) / unitBaseQuantity);
}

/** Converts a quantity typed in `unit` into the base unit, both in thousandths. */
export function toBaseQuantity(quantity: number, unitBaseQuantity: number) {
  return Math.round((quantity * unitBaseQuantity) / BASE_UNIT_QUANTITY);
}

/** A line's captured unit: null id means the article's base unit. */
export type EntryUnitRef = {
  entryUnitId: string | null;
  entryUnitBaseQuantity: number | null;
};

/**
 * Formats a stored base quantity in the unit it was captured in, e.g. "2 caja (24 kg)", using
 * the article's units. Lines captured in the base unit, or in a unit the article no longer
 * has, read in the base unit: "24 kg".
 */
export function formatEntryQuantity(
  baseQuantity: number | null | undefined,
  entry: EntryUnitRef,
  options: UnitOption[],
) {
  if (baseQuantity == null) return formatStoredQuantity(baseQuantity);
  const baseSymbol = options.find((option) => option.isBase)?.symbol;
  const base = baseSymbol
    ? `${formatStoredQuantity(baseQuantity)} ${baseSymbol}`
    : formatStoredQuantity(baseQuantity);
  const entryUnit = options.find((option) => option.id === entry.entryUnitId);
  if (!entryUnit || entryUnit.isBase || !entry.entryUnitBaseQuantity) return base;
  const entered = fromBaseQuantity(baseQuantity, entry.entryUnitBaseQuantity);
  return `${formatStoredQuantity(entered)} ${entryUnit.symbol} (${base})`;
}

/** Input text for a stored base quantity shown in the line's captured unit. */
export function entryQuantityToInput(baseQuantity: number | null | undefined, entry: EntryUnitRef) {
  if (baseQuantity == null) return "";
  return storedQuantityToInput(
    entry.entryUnitBaseQuantity
      ? fromBaseQuantity(baseQuantity, entry.entryUnitBaseQuantity)
      : baseQuantity,
  );
}

/** Describes an equivalence, e.g. "1 caja = 12 kg". */
export function describeEquivalence(unit: UnitOption, baseSymbol: string) {
  return `1 ${unit.symbol} = ${formatStoredQuantity(unit.baseQuantity)} ${baseSymbol}`;
}
