import { describe, expect, test } from "bun:test";

import { changeIncident, checkAssignee, type IncidentState } from "../entities/incident.js";
import {
  acceptedQuantity,
  checkCompletable,
  checkReceivable,
  receivedAmount,
} from "../entities/receipt.js";

const branchId = "20000000-0000-4000-8000-000000000001";
const otherBranchId = "20000000-0000-4000-8000-000000000002";
const actorId = "00000000-0000-4000-8000-000000000001";
const now = new Date("2026-12-11T12:00:00.000Z");
const open: IncidentState = {
  status: "open",
  assignedTo: null,
  resolution: null,
  resolvedBy: null,
  resolvedAt: null,
};

describe("receipt rules", () => {
  test("only submitted orders of the viewer's branch are received", () => {
    const submitted = { branchId, status: "submitted" };

    expect(checkReceivable(submitted, undefined).isOk()).toBe(true);
    expect(checkReceivable(submitted, { role: "manager", branchId }).isOk()).toBe(true);
    expect(
      checkReceivable(submitted, { role: "manager", branchId: otherBranchId }).unwrapErr().code,
    ).toBe("BRANCH_ACCESS_DENIED");
    expect(checkReceivable({ branchId, status: "fulfilled" }, undefined).unwrapErr().code).toBe(
      "REPLENISHMENT_NOT_SUBMITTED",
    );
  });

  test("completes unless its day was closed, once every item was checked", () => {
    const checked = [{ checkedAt: now }];

    expect(checkCompletable("open", checked).isOk()).toBe(true);
    expect(checkCompletable("closed", checked).unwrapErr().code).toBe("INVENTORY_DAY_CLOSED");
    // A receipt needs no inventory day: only a closed count day blocks it.
    expect(checkCompletable(undefined, checked).isOk()).toBe(true);
    expect(checkCompletable("open", []).unwrapErr().code).toBe("RECEIPT_HAS_NO_ITEMS");
    expect(checkCompletable("open", [{ checkedAt: null }]).unwrapErr().code).toBe(
      "RECEIPT_ITEMS_NOT_REVIEWED",
    );
  });

  test("only items in good condition count as received stock", () => {
    expect(acceptedQuantity({ condition: "good", receivedQuantity: 250 })).toBe(250);
    expect(acceptedQuantity({ condition: "damaged", receivedQuantity: 250 })).toBe(0);
  });

  test("prices the received quantity and refuses amounts out of range", () => {
    expect(receivedAmount(2000, 4200).unwrap()).toBe(8400);
    expect(receivedAmount(Number.MAX_SAFE_INTEGER, 4200).unwrapErr().code).toBe(
      "INVALID_RECEIPT_AMOUNT",
    );
  });
});

describe("incident rules", () => {
  test("a manager only assigns managers of their own branch", () => {
    const manager = { role: "manager" as const, branchId };

    expect(checkAssignee(manager, { role: "manager", branchId }).isOk()).toBe(true);
    expect(checkAssignee(manager, { role: "admin", branchId: null }).isOk()).toBe(true);
    expect(
      checkAssignee(manager, { role: "manager", branchId: otherBranchId }).unwrapErr().code,
    ).toBe("BRANCH_ACCESS_DENIED");
    expect(
      checkAssignee(
        { role: "admin", branchId: null },
        { role: "manager", branchId: otherBranchId },
      ).isOk(),
    ).toBe(true);
  });

  test("resolving needs a resolution and records who and when", () => {
    expect(changeIncident(open, { status: "resolved" }, actorId, now).unwrapErr().code).toBe(
      "INCIDENT_RESOLUTION_REQUIRED",
    );

    const resolved = changeIncident(
      open,
      { status: "resolved", resolution: "Repuesto" },
      actorId,
      now,
    ).unwrap();
    expect(resolved).toMatchObject({ resolvedBy: actorId, resolvedAt: now });

    const later = new Date("2026-12-12T12:00:00.000Z");
    expect(changeIncident(resolved, { status: "closed" }, actorId, later).unwrap().resolvedAt).toBe(
      now,
    );
    expect(changeIncident(resolved, { status: "open" }, actorId, later).unwrap()).toMatchObject({
      resolvedBy: null,
      resolvedAt: null,
    });
  });

  test("closing does not need a resolution; assigning keeps the rest", () => {
    expect(changeIncident(open, { status: "closed" }, actorId, now).isOk()).toBe(true);
    expect(changeIncident(open, { assignedTo: actorId }, actorId, now).unwrap()).toEqual({
      ...open,
      assignedTo: actorId,
    });
  });
});
