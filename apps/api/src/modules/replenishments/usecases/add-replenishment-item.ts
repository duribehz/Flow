import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { ReplenishmentDetail } from "../entities/replenishment.js";
import type { AddItemError, ReplenishmentRepo } from "../interfaces/replenishment-repo.js";

export const AddReplenishmentItemRequest = z
  .object({
    supplyId: z.uuid(),
    usagePurposeId: z.uuid(),
    supplierId: z
      .uuid()
      .optional()
      .describe("Supplier to order from; must be one of the article's suppliers."),
    requestedQuantity: storedQuantitySchema,
    unitId: z
      .uuid()
      .nullable()
      .optional()
      .describe(
        "Unit requestedQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
      ),
  })
  .openapi("AddReplenishmentItem");

export type AddReplenishmentItemRequest = z.infer<typeof AddReplenishmentItemRequest>;

export function addReplenishmentItemUseCase(
  replenishmentId: string,
  data: AddReplenishmentItemRequest,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, AddItemError>> {
  return deps.replenishmentRepo.addItem(replenishmentId, data);
}
