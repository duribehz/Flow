import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import type { ReplenishmentDetail } from "../entities/replenishment.js";
import type { AdjustItemTotalError, ReplenishmentRepo } from "../interfaces/replenishment-repo.js";

export const AdjustReplenishmentItemTotalRequest = z
  .object({ lineTotal: moneyCentsSchema.describe("Corrected subtotal of the line, in cents.") })
  .openapi("AdjustReplenishmentItemTotal");

/** Corrects a line's subtotal once the order was sent or received. */
export function adjustReplenishmentItemTotalUseCase(
  replenishmentId: string,
  itemId: string,
  lineTotal: number,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, AdjustItemTotalError>> {
  return deps.replenishmentRepo.adjustItemTotal(replenishmentId, itemId, lineTotal);
}
