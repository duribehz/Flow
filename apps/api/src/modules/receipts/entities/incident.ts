import { Err, Ok, type Result } from "oxide.ts";

import { seesAllBranches, type BranchViewer } from "../../branches/entities/branch.js";

export const INCIDENT_TYPES = [
  "missing",
  "damaged",
  "excess",
  "expired",
  "incorrect",
  "other",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_STATUSES = ["open", "investigating", "resolved", "closed"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** A problem found with a receipt item while receiving it. */
export type Incident = {
  id: string;
  incidentNumber: string;
  receiptId: string;
  receiptItemId: string | null;
  type: IncidentType;
  status: IncidentStatus;
  description: string;
  reportedBy: { id: string; userName: string };
  assignedTo: { id: string; userName: string } | null;
  resolution: string | null;
  resolvedBy: { id: string; userName: string } | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type IncidentChanges = {
  status?: IncidentStatus;
  assignedTo?: string | null;
  resolution?: string | null;
};

/** The stored fields of an incident that changes touch. */
export type IncidentState = {
  status: IncidentStatus;
  assignedTo: string | null;
  resolution: string | null;
  resolvedBy: string | null;
  resolvedAt: Date | null;
};

// Rules:
// - incidents are reported while the receipt is in progress, against one of its items;
// - resolving an incident needs a resolution; resolved and closed incidents record who and when;
// - a manager only assigns incidents to managers of their own branch (or to non-managers).

export class IncidentNotFoundError extends Error {
  readonly code = "INCIDENT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Incident not found");
  }
}

export class AssigneeNotFoundError extends Error {
  readonly code = "USER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Assigned user not found");
  }
}

export class AssigneeOtherBranchError extends Error {
  readonly code = "BRANCH_ACCESS_DENIED";
  readonly kind = "forbidden";
  constructor() {
    super("Managers can only assign incidents within their branch");
  }
}

export class IncidentResolutionRequiredError extends Error {
  readonly code = "INCIDENT_RESOLUTION_REQUIRED";
  readonly kind = "invalid";
  constructor() {
    super("Resolution is required to resolve an incident");
  }
}

export function checkAssignee(
  viewer: BranchViewer,
  assignee: { role: string; branchId: string | null },
): Result<void, AssigneeOtherBranchError> {
  const otherBranchManager =
    !seesAllBranches(viewer) &&
    assignee.role === "manager" &&
    assignee.branchId !== viewer.branchId;
  return otherBranchManager ? Err(new AssigneeOtherBranchError()) : Ok(undefined);
}

/** The incident's state after `actorId` applies `changes` at `now`. */
export function changeIncident(
  current: IncidentState,
  changes: IncidentChanges,
  actorId: string,
  now: Date,
): Result<IncidentState, IncidentResolutionRequiredError> {
  const status = changes.status ?? current.status;
  const resolution = changes.resolution === undefined ? current.resolution : changes.resolution;
  // Closing only needs the resolution when the incident is marked resolved.
  if (status === "resolved" && !resolution?.trim()) {
    return Err(new IncidentResolutionRequiredError());
  }

  const isResolved = status === "resolved" || status === "closed";
  return Ok({
    status,
    assignedTo: changes.assignedTo === undefined ? current.assignedTo : changes.assignedTo,
    resolution,
    resolvedBy: isResolved ? actorId : null,
    resolvedAt: isResolved ? (current.resolvedAt ?? now) : null,
  });
}
