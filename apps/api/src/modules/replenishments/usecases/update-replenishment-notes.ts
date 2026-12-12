import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { ReplenishmentDetail } from "../entities/replenishment.js";
import type { DraftChangeError, ReplenishmentRepo } from "../interfaces/replenishment-repo.js";

export const UpdateReplenishmentNotesRequest = z
  .object({ notes: z.string().trim().min(1).max(2000).nullable() })
  .openapi("UpdateReplenishmentNotes");

export function updateReplenishmentNotesUseCase(
  replenishmentId: string,
  notes: string | null,
  deps: { replenishmentRepo: ReplenishmentRepo },
): Promise<Result<ReplenishmentDetail, DraftChangeError>> {
  return deps.replenishmentRepo.updateNotes(replenishmentId, notes);
}
