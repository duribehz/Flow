import type { NewUser, User, UserChanges, UserProfile } from "../entities/user.js";

/** What changing a user ended in. */
export type UpdateUserOutcome =
  | { status: "updated"; user: UserProfile }
  | { status: "not_found" }
  | { status: "user_name_taken" };

export interface UserRepo {
  /** Every user, ordered by user name. */
  findAll(): Promise<UserProfile[]>;
  findById(id: string): Promise<User | undefined>;
  /** Stores a new user. Returns undefined, storing nothing, when the user name is taken. */
  insert(user: NewUser): Promise<UserProfile | undefined>;
  update(id: string, changes: UserChanges): Promise<UpdateUserOutcome>;
  branchExists(branchId: string): Promise<boolean>;
  /**
   * Permanently deletes a user and every record they created or touched, plus the records that
   * depend on those, all or nothing. Returns undefined when the user does not exist.
   */
  deleteWithHistory(id: string): Promise<{ id: string } | undefined>;
}
