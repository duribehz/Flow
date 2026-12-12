import { Err, Ok, type Result } from "oxide.ts";

import type { UsagePurpose } from "../entities/usage-purpose.js";
import type { UsagePurposeRepo } from "../interfaces/usage-purpose-repo.js";
import { UsagePurposeNotFoundError } from "./errors.js";

export async function getUsagePurposeUseCase(
  usagePurposeId: string,
  deps: { usagePurposeRepo: UsagePurposeRepo },
): Promise<Result<UsagePurpose, UsagePurposeNotFoundError>> {
  const usagePurpose = await deps.usagePurposeRepo.findById(usagePurposeId);
  return usagePurpose ? Ok(usagePurpose) : Err(new UsagePurposeNotFoundError());
}
