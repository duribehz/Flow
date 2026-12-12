import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import { INCIDENT_TYPES, type Incident } from "../entities/incident.js";
import type { CreateIncidentError, ReceiptRepo } from "../interfaces/receipt-repo.js";
import { findAccessibleReceipt } from "./common.js";

export const CreateIncidentRequest = z
  .object({
    receiptId: z.uuid(),
    receiptItemId: z.uuid(),
    type: z.enum(INCIDENT_TYPES),
    description: z.string().trim().min(1).max(4000),
  })
  .openapi("CreateIncident");

export type CreateIncidentRequest = z.infer<typeof CreateIncidentRequest>;

/** Reports a problem with a receipt item while it is being received. */
export async function createIncidentUseCase(
  actorId: string,
  data: CreateIncidentRequest,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<Incident, CreateIncidentError | BranchForbiddenError>> {
  const receipt = await findAccessibleReceipt(deps.receiptRepo, data.receiptId, viewer);
  if (receipt.isErr()) return receipt;
  return deps.receiptRepo.createIncident(actorId, data);
}
