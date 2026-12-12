import { Err, Ok, type Result } from "oxide.ts";

export const USER_ROLES = ["manager", "admin", "super_admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Someone who signs in. A manager runs one branch; admins and the super admin run them all. */
export type User = {
  id: string;
  userName: string;
  // Users created before names existed have none; new users always have both.
  firstName: string | null;
  lastName: string | null;
  passwordHash: string;
  role: UserRole;
  branchId: string | null;
  active: boolean;
  createdAt: Date;
};

/** A user as others see them: no password, and the branch with its name. */
export type UserProfile = Omit<User, "passwordHash" | "branchId"> & {
  branch: { id: string; name: string } | null;
};

export type NewUser = Pick<
  User,
  "userName" | "firstName" | "lastName" | "passwordHash" | "role" | "branchId"
>;

export type UserChanges = Partial<Omit<User, "id" | "createdAt">>;

/** Something done to a user that the super admin is protected from. */
export type UserAction = "modify" | "deactivate" | "delete";

// Rules:
// - a manager is assigned to exactly one branch; no one else is assigned to any;
// - the super admin cannot be changed, deactivated or deleted from user administration;
// - no one deactivates or deletes their own user;
// - a user is deactivated before it can be deleted.

export class ManagerBranchRequiredError extends Error {
  readonly code = "MANAGER_BRANCH_REQUIRED";
  readonly kind = "invalid";
  constructor() {
    super("Managers must be assigned to a branch");
  }
}

const PROTECTED_MESSAGES: Record<UserAction, string> = {
  modify: "The super admin cannot be modified here",
  deactivate: "The super admin cannot be deactivated",
  delete: "The super admin cannot be deleted",
};

export class SuperAdminProtectedError extends Error {
  readonly code = "SUPER_ADMIN_PROTECTED";
  readonly kind = "forbidden";
  constructor(action: UserAction) {
    super(PROTECTED_MESSAGES[action]);
  }
}

export class CannotDeactivateSelfError extends Error {
  readonly code = "CANNOT_DEACTIVATE_SELF";
  readonly kind = "invalid";
  constructor() {
    super("You cannot deactivate your own user");
  }
}

export class CannotDeleteSelfError extends Error {
  readonly code = "CANNOT_DELETE_SELF";
  readonly kind = "invalid";
  constructor() {
    super("You cannot delete your own user");
  }
}

export class UserStillActiveError extends Error {
  readonly code = "USER_STILL_ACTIVE";
  readonly kind = "conflict";
  constructor() {
    super("Deactivate the user before deleting it");
  }
}

/**
 * The branch a user with `role` ends up in: the requested one, else the one they had, for a
 * manager; none for anyone else.
 */
export function branchForRole(
  role: UserRole,
  requestedBranchId: string | null | undefined,
  currentBranchId: string | null = null,
): Result<string | null, ManagerBranchRequiredError> {
  if (role !== "manager") return Ok(null);
  const branchId = requestedBranchId !== undefined ? requestedBranchId : currentBranchId;
  return branchId ? Ok(branchId) : Err(new ManagerBranchRequiredError());
}

export function checkNotSuperAdmin(
  target: Pick<User, "role">,
  action: UserAction,
): Result<void, SuperAdminProtectedError> {
  return target.role === "super_admin" ? Err(new SuperAdminProtectedError(action)) : Ok(undefined);
}

export function checkCanDeactivate(
  actorId: string,
  target: Pick<User, "id" | "role">,
): Result<void, CannotDeactivateSelfError | SuperAdminProtectedError> {
  if (actorId === target.id) return Err(new CannotDeactivateSelfError());
  return checkNotSuperAdmin(target, "deactivate");
}

export function checkCanDelete(
  actorId: string,
  target: Pick<User, "id" | "role" | "active">,
): Result<void, CannotDeleteSelfError | SuperAdminProtectedError | UserStillActiveError> {
  if (actorId === target.id) return Err(new CannotDeleteSelfError());
  const notSuperAdmin = checkNotSuperAdmin(target, "delete");
  if (notSuperAdmin.isErr()) return notSuperAdmin;
  return target.active ? Err(new UserStillActiveError()) : Ok(undefined);
}
