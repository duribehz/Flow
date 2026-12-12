import type { BranchSupplySetting } from "../entities/branch-supply-setting.js";
import type { BranchSupplySettingRepo } from "../interfaces/branch-supply-setting-repo.js";

export function listBranchSupplySettingsUseCase(
  branchId: string,
  deps: { settingRepo: BranchSupplySettingRepo },
): Promise<BranchSupplySetting[]> {
  return deps.settingRepo.findAll(branchId);
}
