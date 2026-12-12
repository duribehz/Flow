import { Err, Ok, type Result } from "oxide.ts";

import type { BranchForbiddenError, BranchViewer } from "../../branches/entities/branch.js";
import { IncidentNotFoundError, type Incident } from "../entities/incident.js";
import type { ReceiptNotFoundError } from "../entities/receipt.js";
import type { ReceiptRepo } from "../interfaces/receipt-repo.js";
import { findAccessibleReceipt } from "./common.js";

export type GetIncidentError = IncidentNotFoundError | ReceiptNotFoundError | BranchForbiddenError;

export async function getIncidentUseCase(
  incidentId: string,
  viewer: BranchViewer,
  deps: { receiptRepo: ReceiptRepo },
): Promise<Result<Incident, GetIncidentError>> {
  const incident = await deps.receiptRepo.findIncident(incidentId);
  if (!incident) return Err(new IncidentNotFoundError());
  const receipt = await findAccessibleReceipt(deps.receiptRepo, incident.receiptId, viewer);
  return receipt.isErr() ? receipt : Ok(incident);
}
