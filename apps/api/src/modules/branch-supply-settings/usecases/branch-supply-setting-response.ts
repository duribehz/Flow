import { z } from "@hono/zod-openapi";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import { SETTING_MODES, type BranchSupplySetting } from "../entities/branch-supply-setting.js";

export const WeeklyTargetSchema = z.object({
  weekday: z.number().int().min(1).max(7),
  targetQuantity: storedQuantitySchema,
});

export const BranchSupplySettingResponse = z
  .object({
    id: z.uuid(),
    branchId: z.uuid(),
    supplyId: z.uuid(),
    mode: z.enum(SETTING_MODES),
    defaultUsagePurposeId: z.uuid(),
    active: z.boolean(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    weeklyTargets: z.array(WeeklyTargetSchema),
  })
  .openapi("BranchSupplySetting");

export function toBranchSupplySettingResponse(setting: BranchSupplySetting) {
  return {
    ...setting,
    weeklyTargets: setting.weeklyTargets.toSorted((a, b) => a.weekday - b.weekday),
    createdAt: setting.createdAt.toISOString(),
    updatedAt: setting.updatedAt.toISOString(),
  };
}
