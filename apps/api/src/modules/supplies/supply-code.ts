export const MAX_SUPPLY_CODE_ATTEMPTS = 3;

export function generateSupplyCode() {
  return Bun.randomUUIDv7().replaceAll("-", "").slice(-8).toUpperCase();
}
