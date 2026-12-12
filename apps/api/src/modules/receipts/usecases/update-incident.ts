import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { BranchViewer } from "../../branches/entities/branch.js";
import { INCIDENT_STATUSES, type Incident } from "../entities/incident.js";
import type { ReceiptRepo, UpdateIncidentError } from "../interfaces/receipt-repo.js";
import { getIncidentUseCase, type GetIncidentError } from "./get-incident.js";

export const UpdateIncidentRequest = z
  .object({
    status: z.enum(INCIDENT_STATUSES).optional(),
    assignedTo: z.uuid().nullable().optional(),
    resolution: z.string().trim().min(1).max(4000).nullable().optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.assignedTo !== undefined ||
      value.resolution !== undefined,
    { message: "At least one field is required" },
  )
  .openapi("UpdateIncident");

export type UpdateIncidentRequest = z.infer<typeof UpdateIncidentRequest>;

/** Changes an incident's status, assignee or resolution. */
export async function updateIncidentUseCase(
  incidentId: string,
  actorId: string,
  data: UpdateIncidentRequest,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<Incident, GetIncidentError | UpdateIncidentError>> {
  const incident = await getIncidentUseCase(incidentId, viewer, deps);
  if (incident.isErr()) return incident;
  return deps.receiptRepo.updateIncident(incidentId, actorId, data, viewer);
}
