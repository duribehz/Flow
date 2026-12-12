import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { ReplenishmentDetail } from "../entities/replenishment.js";
import type { ReplenishmentRepo, UpdateItemError } from "../interfaces/replenishment-repo.js";

export const UpdateReplenishmentItemRequest = z
  .object({
    usagePurposeId: z.uuid().optional(),
    supplierId: z
      .uuid()
      .optional()
      .describe("Supplier to order from; must be one of the article's suppliers."),
    requestedQuantity: storedQuantitySchema.optional(),
    unitId: z
      .uuid()
      .nullable()
      .optional()
      .describe(
        "Unit requestedQuantity is expressed in: the base unit or one of the article's extra units. Omitted means the base unit.",
      ),
  })
  .refine((value) => value.unitId === undefined || value.requestedQuantity !== undefined, {
    message: "A unit can only be given together with requestedQuantity",
  })
  .refine(
    (value) =>
      value.usagePurposeId !== undefined ||
      value.requestedQuantity !== undefined ||
      value.supplierId !== undefined,
    { message: "At least one field is required" },
  )
  .openapi("UpdateReplenishmentItem");

export type UpdateReplenishmentItemRequest = z.infer<typeof UpdateReplenishmentItemRequest>;

export function updateReplenishmentItemUseCase(
  replenishmentId: string,
  itemId: string,
  data: UpdateReplenishmentItemRequest,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, UpdateItemError>> {
  return deps.replenishmentRepo.updateItem(replenishmentId, itemId, data);
}
