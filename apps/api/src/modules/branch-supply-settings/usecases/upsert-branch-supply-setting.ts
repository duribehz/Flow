import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  checkDefaultUsagePurpose,
  createBranchSupplySetting,
  SETTING_MODES,
  type BranchSupplySetting,
  type SettingRuleError,
  type UsagePurposeInactiveError,
} from "../entities/branch-supply-setting.js";
import type { BranchSupplySettingRepo } from "../interfaces/branch-supply-setting-repo.js";
import { WeeklyTargetSchema } from "./branch-supply-setting-response.js";

export const UpsertBranchSupplySettingRequest = z
  .object({
    mode: z.enum(SETTING_MODES),
    defaultUsagePurposeId: z.uuid(),
    active: z.boolean(),
    weeklyTargets: z.array(WeeklyTargetSchema),
  })
  .superRefine((value, ctx) => {
    if (
      new Set(value.weeklyTargets.map((target) => target.weekday)).size !==
      value.weeklyTargets.length
    ) {
      ctx.addIssue({ code: "custom", message: "Weekdays must be unique", path: ["weeklyTargets"] });
    }
    if (value.mode === "fixed" && value.weeklyTargets.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Fixed settings require at least one weekly target",
        path: ["weeklyTargets"],
      });
    }
    if (value.mode === "on_demand" && value.weeklyTargets.length !== 0) {
      ctx.addIssue({
        code: "custom",
        message: "On-demand settings cannot have weekly targets",
        path: ["weeklyTargets"],
      });
    }
  })
  .openapi("UpsertBranchSupplySetting");

export type UpsertBranchSupplySettingRequest = z.infer<typeof UpsertBranchSupplySettingRequest>;

export class BranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}

export class SupplyNotFoundError extends Error {
  readonly code = "SUPPLY_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Supply not found");
  }
}

export class UsagePurposeNotFoundError extends Error {
  readonly code = "USAGE_PURPOSE_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Usage purpose not found");
  }
}

export type UpsertBranchSupplySettingError =
  | SettingRuleError
  | BranchNotFoundError
  | SupplyNotFoundError
  | UsagePurposeNotFoundError
  | UsagePurposeInactiveError;

/** Creates or replaces how a branch restocks an article. */
export async function upsertBranchSupplySettingUseCase(
  branchId: string,
  supplyId: string,
  data: UpsertBranchSupplySettingRequest,
  deps: { settingRepo: BranchSupplySettingRepo },
): Promise<Result<BranchSupplySetting, UpsertBranchSupplySettingError>> {
  const setting = createBranchSupplySetting({ branchId, supplyId, ...data });
  if (setting.isErr()) return setting;

  const repo = deps.settingRepo;
  if (!(await repo.branchExists(branchId))) return Err(new BranchNotFoundError());
  if (!(await repo.supplyExists(supplyId))) return Err(new SupplyNotFoundError());

  const purposeActive = await repo.usagePurposeActive(data.defaultUsagePurposeId);
  if (purposeActive === undefined) return Err(new UsagePurposeNotFoundError());
  const purposeAllowed = checkDefaultUsagePurpose(
    data,
    purposeActive,
    await repo.find(branchId, supplyId),
  );
  if (purposeAllowed.isErr()) return purposeAllowed;

  return Ok(await repo.save(setting.unwrap()));
}
