import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  branchForRole,
  USER_ROLES,
  type ManagerBranchRequiredError,
  type UserProfile,
} from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserBranchNotFoundError, UserNameConflictError } from "./errors.js";

export const CreateUserRequest = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(150),
    userName: z.string().trim().min(3).max(100).toLowerCase(),
    password: z.string().min(12).max(200),
    role: z.enum(USER_ROLES),
    branchId: z.uuid().nullable().optional(),
  })
  .superRefine((value, context) => {
    if (value.role === "manager" && !value.branchId) {
      context.addIssue({
        code: "custom",
        path: ["branchId"],
        message: "Managers must be assigned to a branch",
      });
    }
    if (value.role !== "manager" && value.branchId) {
      context.addIssue({
        code: "custom",
        path: ["branchId"],
        message: "Only managers can be assigned to a branch",
      });
    }
  })
  .openapi("CreateUser");

export type CreateUserRequest = z.infer<typeof CreateUserRequest>;

export type CreateUserError =
  | ManagerBranchRequiredError
  | UserBranchNotFoundError
  | UserNameConflictError;

export async function createUserUseCase(
  data: CreateUserRequest,
  deps: { userRepo: UserRepo; hashPassword: (password: string) => Promise<string> },
): Promise<Result<UserProfile, CreateUserError>> {
  const branchId = branchForRole(data.role, data.branchId);
  if (branchId.isErr()) return branchId;
  if (branchId.unwrap() && !(await deps.userRepo.branchExists(branchId.unwrap()!))) {
    return Err(new UserBranchNotFoundError());
  }

  const created = await deps.userRepo.insert({
    userName: data.userName,
    firstName: data.firstName,
    lastName: data.lastName,
    passwordHash: await deps.hashPassword(data.password),
    role: data.role,
    branchId: branchId.unwrap(),
  });
  return created ? Ok(created) : Err(new UserNameConflictError());
}
