import { z } from "@hono/zod-openapi";

import { moneyCentsSchema, storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { SupplyDetail } from "../interfaces/supply-repo.js";

export const SupplyResponse = z
  .object({
    id: z.uuid(),
    sku: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    unitCost: moneyCentsSchema,
    active: z.boolean(),
    trackInventory: z.boolean(),
    category: z.object({
      id: z.uuid(),
      name: z.string(),
    }),
    unit: z.object({
      id: z.uuid(),
      name: z.string(),
      symbol: z.string(),
    }),
    suppliers: z.array(
      z.object({
        id: z.uuid(),
        name: z.string(),
      }),
    ),
    extraUnits: z.array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        symbol: z.string(),
        baseQuantity: storedQuantitySchema,
      }),
    ),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("Supply");

export type SupplyResponse = z.infer<typeof SupplyResponse>;

/** A supply as the API returns it: dates as ISO strings. */
export function toSupplyResponse(supply: SupplyDetail): SupplyResponse {
  return {
    ...supply,
    createdAt: supply.createdAt.toISOString(),
    updatedAt: supply.updatedAt.toISOString(),
  };
}
