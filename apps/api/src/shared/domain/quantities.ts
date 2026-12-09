import { z } from "@hono/zod-openapi";

export const storedQuantitySchema = z
  .number()
  .int()
  .safe()
  .nonnegative()
  .describe(
    "Stored quantity as a nonnegative integer in thousandths of the base unit (1000 = 1 unit).",
  );

export const moneyCentsSchema = z
  .number()
  .int()
  .safe()
  .nonnegative()
  .describe("Money amount in integer cents.");

export function toStoredQuantity(quantity: number) {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new RangeError("Quantity must be a finite nonnegative number");
  }

  const source = quantity.toString().toLowerCase();
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(source);
  if (!match) throw new RangeError("Quantity must be a finite nonnegative number");

  const integerPart = match[1]!;
  const fractionPart = match[2] ?? "";
  const exponent = Number(match[3] ?? 0);
  const digits = BigInt(`${integerPart}${fractionPart}`);
  const decimalPlaces = fractionPart.length - exponent;
  let stored: bigint;

  if (decimalPlaces <= 3) {
    stored = digits * 10n ** BigInt(3 - decimalPlaces);
  } else {
    const divisor = 10n ** BigInt(decimalPlaces - 3);
    if (digits % divisor !== 0n) {
      throw new RangeError("Quantity supports at most three decimal places");
    }
    stored = digits / divisor;
  }

  if (stored > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Stored quantity exceeds the safe integer range");
  }
  return Number(stored);
}

export function fromStoredQuantity(quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError("Stored quantity must be a safe nonnegative integer");
  }
  return quantity / 1000;
}

export function calculateLineTotal(storedQuantity: number, unitCostCents: number) {
  if (
    !Number.isSafeInteger(storedQuantity) ||
    !Number.isSafeInteger(unitCostCents) ||
    storedQuantity < 0 ||
    unitCostCents < 0
  ) {
    throw new RangeError("Quantity and unit cost must be safe nonnegative integers");
  }

  // storedQuantity is in thousandths; the result is rounded half-up to whole cents.
  const total = (BigInt(storedQuantity) * BigInt(unitCostCents) + 500n) / 1000n;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Line total exceeds the safe integer range");
  }
  return Number(total);
}

export function assertSafeStoredQuantity(quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError("Stored quantity must be a safe nonnegative integer");
  }
  return quantity;
}

/**
 * Converts a quantity captured in one of an article's extra units into its base unit. Both
 * quantities are stored in thousandths; `unitBaseQuantity` is what one of that unit equals in
 * the base unit (also in thousandths). Rounds half-up to the nearest thousandth.
 */
export function toBaseQuantity(enteredQuantity: number, unitBaseQuantity: number) {
  assertSafeStoredQuantity(enteredQuantity);
  if (!Number.isSafeInteger(unitBaseQuantity) || unitBaseQuantity <= 0) {
    throw new RangeError("Unit equivalence must be a safe positive integer");
  }
  const base = (BigInt(enteredQuantity) * BigInt(unitBaseQuantity) + 500n) / 1000n;
  if (base > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Converted quantity exceeds the safe integer range");
  }
  return Number(base);
}
