import { z } from "@hono/zod-openapi";

import type { BranchViewer } from "../../branches/entities/branch.js";
import { INCIDENT_STATUSES, type Incident } from "../entities/incident.js";
import type { ReceiptRepo } from "../interfaces/receipt-repo.js";
import { scopedBranchId } from "./common.js";

export const ListIncidentsQuery = z.object({
  receiptId: z.uuid().optional(),
  status: z.enum(INCIDENT_STATUSES).optional(),
});

export type ListIncidentsQuery = z.infer<typeof ListIncidentsQuery>;

export function listIncidentsUseCase(
  query: ListIncidentsQuery,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Incident[]> {
  return deps.receiptRepo.findIncidents({ ...query, branchId: scopedBranchId(viewer, undefined) });
}
