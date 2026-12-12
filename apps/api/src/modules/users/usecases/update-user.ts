import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  branchForRole,
  checkNotSuperAdmin,
  type ManagerBranchRequiredError,
  type SuperAdminProtectedError,
  type UserChanges,
  type UserProfile,
} from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserBranchNotFoundError, UserNameConflictError, UserNotFoundError } from "./errors.js";

export const UpdateUserRequest = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(150).optional(),
    userName: z.string().trim().min(3).max(100).toLowerCase().optional(),
    password: z.string().min(12).max(200).optional(),
    role: z.enum(["admin", "manager"]).optional(),
    branchId: z.uuid().nullable().optional(),
    active: z.boolean().optional(),
  })
  .openapi("UpdateUser");

export type UpdateUserRequest = z.infer<typeof UpdateUserRequest>;

export type UpdateUserError =
  | UserNotFoundError
  | SuperAdminProtectedError
  | ManagerBranchRequiredError
  | UserBranchNotFoundError
  | UserNameConflictError;

/** Changes a user's name, password, role, branch or status. */
export async function updateUserUseCase(
  targetId: string,
  data: UpdateUserRequest,
  deps: { userRepo: UserRepo; hashPassword: (password: string) => Promise<string> },
): Promise<Result<UserProfile, UpdateUserError>> {
  const target = await deps.userRepo.findById(targetId);
  if (!target) return Err(new UserNotFoundError());

  const notSuperAdmin = checkNotSuperAdmin(target, "modify");
  if (notSuperAdmin.isErr()) return notSuperAdmin;

  const role = data.role ?? target.role;
  const branchId = branchForRole(role, data.branchId, target.branchId);
  if (branchId.isErr()) return branchId;
  if (branchId.unwrap() && !(await deps.userRepo.branchExists(branchId.unwrap()!))) {
    return Err(new UserBranchNotFoundError());
  }

  const changes: UserChanges = { role, branchId: branchId.unwrap() };
  if (data.userName !== undefined) changes.userName = data.userName;
  if (data.firstName !== undefined) changes.firstName = data.firstName;
  if (data.lastName !== undefined) changes.lastName = data.lastName;
  if (data.active !== undefined) changes.active = data.active;
  if (data.password !== undefined) changes.passwordHash = await deps.hashPassword(data.password);

  const outcome = await deps.userRepo.update(targetId, changes);
  switch (outcome.status) {
    case "updated":
      return Ok(outcome.user);
    case "not_found":
      return Err(new UserNotFoundError());
    case "user_name_taken":
      return Err(new UserNameConflictError());
  }
}
