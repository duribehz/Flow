import type {
  BranchSupplySetting,
  NewBranchSupplySetting,
} from "../entities/branch-supply-setting.js";

export interface BranchSupplySettingRepo {
  /** A branch's settings, ordered by article, with weekly targets ordered by weekday. */
  findAll(branchId: string): Promise<BranchSupplySetting[]>;
  find(branchId: string, supplyId: string): Promise<BranchSupplySetting | undefined>;
  /** Creates the branch's setting for the article, or replaces it with its weekly targets. */
  save(setting: NewBranchSupplySetting): Promise<BranchSupplySetting>;
  branchExists(branchId: string): Promise<boolean>;
  supplyExists(supplyId: string): Promise<boolean>;
  /** Whether the usage purpose is active, or undefined when it does not exist. */
  usagePurposeActive(usagePurposeId: string): Promise<boolean | undefined>;
}
