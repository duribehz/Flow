import { Err, Ok, type Result } from "oxide.ts";

import {
  checkCanDelete,
  CannotDeleteSelfError,
  type SuperAdminProtectedError,
  type UserStillActiveError,
} from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserNotFoundError } from "./errors.js";

export type DeleteUserPermanentlyError =
  | CannotDeleteSelfError
  | UserNotFoundError
  | SuperAdminProtectedError
  | UserStillActiveError;

/** Permanently deletes a deactivated user and all of their records. */
export async function deleteUserPermanentlyUseCase(
  actorId: string,
  targetId: string,
  deps: { userRepo: UserRepo },
): Promise<Result<{ id: string }, DeleteUserPermanentlyError>> {
  // Checked before looking the user up: deleting yourself is refused whoever you are.
  if (actorId === targetId) return Err(new CannotDeleteSelfError());

  const target = await deps.userRepo.findById(targetId);
  if (!target) return Err(new UserNotFoundError());

  const allowed = checkCanDelete(actorId, target);
  if (allowed.isErr()) return allowed;

  const deleted = await deps.userRepo.deleteWithHistory(targetId);
  return deleted ? Ok(deleted) : Err(new UserNotFoundError());
}
