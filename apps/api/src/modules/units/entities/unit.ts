import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 100;
const MAX_SYMBOL_LENGTH = 20;

/** A unit articles are counted in, e.g. "Kilogramo" (kg). */
export type Unit = {
  id: string;
  name: string;
  symbol: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type NewUnit = Pick<Unit, "name" | "symbol" | "active">;

// Rules: a unit has a name of 1 to 100 characters and a symbol of 1 to 20, both trimmed.

export class InvalidUnitNameError extends Error {
  readonly code = "INVALID_UNIT_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Unit name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export class InvalidUnitSymbolError extends Error {
  readonly code = "INVALID_UNIT_SYMBOL";
  readonly kind = "invalid";
  constructor() {
    super(`Unit symbol must have between 1 and ${MAX_SYMBOL_LENGTH} characters`);
  }
}

export type UnitRuleError = InvalidUnitNameError | InvalidUnitSymbolError;

export function createUnit(data: NewUnit): Result<NewUnit, UnitRuleError> {
  const name = data.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) return Err(new InvalidUnitNameError());

  const symbol = data.symbol.trim();
  if (symbol.length === 0 || symbol.length > MAX_SYMBOL_LENGTH) {
    return Err(new InvalidUnitSymbolError());
  }

  return Ok({ ...data, name, symbol });
}
