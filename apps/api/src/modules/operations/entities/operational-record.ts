import { Err, Ok, type Result } from "oxide.ts";

import type { UserRole } from "../../users/entities/user.js";

/** The kinds of operational record an admin can delete, with everything that depends on them. */
export const OPERATIONAL_RECORD_KINDS = [
  "inventoryDay",
  "replenishment",
  "receipt",
  "incident",
  "transfer",
] as const;
export type OperationalRecordKind = (typeof OPERATIONAL_RECORD_KINDS)[number];

/** Records to delete, plus optional extra conditions that select more of each kind. */
export type OperationalSeeds = {
  dayIds?: string[];
  countIds?: string[];
  requestIds?: string[];
  shipmentIds?: string[];
  receiptIds?: string[];
  incidentIds?: string[];
  transferIds?: string[];
  /** Also include rows created or touched by this user. */
  userId?: string;
};

/** How many records of each kind a deletion removed. */
export type DeletedOperationalRecords = {
  days: number;
  counts: number;
  requests: number;
  shipments: number;
  receipts: number;
  incidents: number;
  transfers: number;
};

export class DeleteRecordsForbiddenError extends Error {
  readonly code = "FORBIDDEN";
  readonly kind = "forbidden";
  constructor() {
    super("Only admins can delete operational records");
  }
}

/** Only admins delete operational records. */
export function checkCanDeleteRecords(role: UserRole): Result<void, DeleteRecordsForbiddenError> {
  return role === "admin" || role === "super_admin"
    ? Ok(undefined)
    : Err(new DeleteRecordsForbiddenError());
}

/** What deleting one record of `kind` starts from. */
export function seedsFor(kind: OperationalRecordKind, id: string): OperationalSeeds {
  return {
    inventoryDay: { dayIds: [id] },
    replenishment: { requestIds: [id] },
    receipt: { receiptIds: [id] },
    incident: { incidentIds: [id] },
    transfer: { transferIds: [id] },
  }[kind];
}
