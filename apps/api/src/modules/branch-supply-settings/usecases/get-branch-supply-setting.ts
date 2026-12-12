import { Err, Ok, type Result } from "oxide.ts";

import type { BranchSupplySetting } from "../entities/branch-supply-setting.js";
import type { BranchSupplySettingRepo } from "../interfaces/branch-supply-setting-repo.js";

export class BranchSupplySettingNotFoundError extends Error {
  readonly code = "BRANCH_SUPPLY_SETTING_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch supply setting not found");
  }
}

export async function getBranchSupplySettingUseCase(
  branchId: string,
  supplyId: string,
  deps: { settingRepo: BranchSupplySettingRepo },
): Promise<Result<BranchSupplySetting, BranchSupplySettingNotFoundError>> {
  const setting = await deps.settingRepo.find(branchId, supplyId);
  return setting ? Ok(setting) : Err(new BranchSupplySettingNotFoundError());
}
