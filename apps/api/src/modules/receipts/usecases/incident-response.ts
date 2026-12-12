import { z } from "@hono/zod-openapi";

import { INCIDENT_STATUSES, INCIDENT_TYPES, type Incident } from "../entities/incident.js";

export const IncidentResponse = z
  .object({
    id: z.uuid(),
    incidentNumber: z.string(),
    receiptId: z.uuid(),
    receiptItemId: z.uuid().nullable(),
    type: z.enum(INCIDENT_TYPES),
    status: z.enum(INCIDENT_STATUSES),
    description: z.string(),
    reportedBy: z.object({ id: z.uuid(), userName: z.string() }),
    assignedTo: z.object({ id: z.uuid(), userName: z.string() }).nullable(),
    resolution: z.string().nullable(),
    resolvedBy: z.object({ id: z.uuid(), userName: z.string() }).nullable(),
    resolvedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("Incident");

export function toIncidentResponse(incident: Incident) {
  return {
    ...incident,
    resolvedAt: incident.resolvedAt?.toISOString() ?? null,
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
  };
}
