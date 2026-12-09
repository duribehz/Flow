import { z } from "@hono/zod-openapi";
import { moneyCentsSchema, storedQuantitySchema } from "@/shared/domain/quantities.js";

export const supplierIdsSchema = z
  .array(z.uuid())
  .min(1)
  .refine((supplierIds) => new Set(supplierIds).size === supplierIds.length, {
    message: "Supplier IDs must be unique",
  });

export const extraUnitsSchema = z
  .array(
    z.object({
      unitId: z.uuid(),
      baseQuantity: storedQuantitySchema
        .min(1)
        .describe("How much one of this unit equals in the base unit, in thousandths."),
    }),
  )
  .max(20)
  .refine((units) => new Set(units.map((unit) => unit.unitId)).size === units.length, {
    message: "Extra units must be unique",
  });

export type ExtraUnitInput = z.infer<typeof extraUnitsSchema>[number];

export const createSupplySchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).nullable().optional(),
    unitId: z.uuid(),
    unitCost: moneyCentsSchema.default(0),
    categoryId: z.uuid(),
    supplierIds: supplierIdsSchema,
    extraUnits: extraUnitsSchema.default([]),
    active: z.boolean().default(true),
    trackInventory: z.boolean().default(false),
  })
  .strict()
  .openapi("CreateSupply");

export type CreateSupplyInput = z.infer<typeof createSupplySchema>;

export const replaceSupplySuppliersSchema = z
  .object({
    supplierIds: supplierIdsSchema,
  })
  .openapi("ReplaceSupplySuppliers");

export type ReplaceSupplySuppliersInput = z.infer<typeof replaceSupplySuppliersSchema>;

export const supplySchema = z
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

export const supplyIdParamsSchema = z.object({
  supplyId: z.uuid().openapi({ param: { name: "supplyId", in: "path" } }),
});

export const updateSupplyInventoryTrackingSchema = z
  .object({ trackInventory: z.boolean() })
  .openapi("UpdateSupplyInventoryTracking");

export const updateSupplySchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).nullable().optional(),
    unitId: z.uuid().optional(),
    unitCost: moneyCentsSchema.optional(),
    categoryId: z.uuid().optional(),
    supplierIds: supplierIdsSchema.optional(),
    extraUnits: extraUnitsSchema.optional(),
    active: z.boolean().optional(),
    trackInventory: z.boolean().optional(),
  })
  .openapi("UpdateSupply");

export type UpdateSupplyInput = z.infer<typeof updateSupplySchema>;

export type SupplyDto = z.infer<typeof supplySchema>;
export type SupplyIdParams = z.infer<typeof supplyIdParamsSchema>;
