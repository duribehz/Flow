import { Err, Ok, type Result } from "oxide.ts";

import {
  checkCanDeactivate,
  CannotDeactivateSelfError,
  type SuperAdminProtectedError,
  type UserProfile,
} from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserNotFoundError } from "./errors.js";

export type DeactivateUserError =
  | CannotDeactivateSelfError
  | UserNotFoundError
  | SuperAdminProtectedError;

/** Deactivates a user (logical delete): they can no longer sign in. */
export async function deactivateUserUseCase(
  actorId: string,
  targetId: string,
  deps: { userRepo: UserRepo },
): Promise<Result<UserProfile, DeactivateUserError>> {
  // Checked before looking the user up: deactivating yourself is refused whoever you are.
  if (actorId === targetId) return Err(new CannotDeactivateSelfError());

  const target = await deps.userRepo.findById(targetId);
  if (!target) return Err(new UserNotFoundError());

  const allowed = checkCanDeactivate(actorId, target);
  if (allowed.isErr()) return allowed;

  const outcome = await deps.userRepo.update(targetId, { active: false });
  return outcome.status === "updated" ? Ok(outcome.user) : Err(new UserNotFoundError());
}
