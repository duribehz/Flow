import type {
  NewUsagePurpose,
  UsagePurpose,
  UsagePurposeChanges,
} from "../entities/usage-purpose.js";

/** What editing a usage purpose ended in. */
export type UpdateUsagePurposeOutcome =
  | { status: "updated"; usagePurpose: UsagePurpose }
  | { status: "not_found" }
  | { status: "name_taken" };

export interface UsagePurposeRepo {
  /** Usage purposes ordered by name; only active or inactive ones when `active` is given. */
  findAll(filters: { active?: boolean }): Promise<UsagePurpose[]>;
  findById(id: string): Promise<UsagePurpose | undefined>;
  /** Stores a new usage purpose. Returns undefined, storing nothing, when the name is taken. */
  insert(usagePurpose: NewUsagePurpose): Promise<UsagePurpose | undefined>;
  update(id: string, changes: UsagePurposeChanges): Promise<UpdateUsagePurposeOutcome>;
}
