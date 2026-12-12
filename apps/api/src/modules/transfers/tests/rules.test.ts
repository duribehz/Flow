import { describe, expect, test } from "bun:test";

import {
  checkCanAccept,
  checkCanCancel,
  checkVisible,
  sourceBranchFor,
} from "../entities/transfer.js";

const north = "10000000-0000-4000-8000-000000000001";
const south = "10000000-0000-4000-8000-000000000002";
const east = "10000000-0000-4000-8000-000000000003";
const admin = { role: "admin" as const, branchId: null };
const northManager = { role: "manager" as const, branchId: north };

describe("transfer rules", () => {
  test("a manager sends from their branch; others choose the source", () => {
    expect(sourceBranchFor(northManager, south, east).unwrap()).toBe(north);
    expect(sourceBranchFor(admin, south, east).unwrap()).toBe(south);
    expect(sourceBranchFor(admin, undefined, east).unwrapErr().code).toBe(
      "TRANSFER_SOURCE_BRANCH_REQUIRED",
    );
    expect(sourceBranchFor(northManager, undefined, north).unwrapErr().code).toBe(
      "TRANSFER_BRANCHES_MUST_DIFFER",
    );
  });

  test("a manager sees transfers their branch sent or received", () => {
    const transfer = { fromBranch: { id: south }, toBranch: { id: north } };

    expect(checkVisible(northManager, transfer).isOk()).toBe(true);
    expect(checkVisible(admin, { fromBranch: { id: south }, toBranch: { id: east } }).isOk()).toBe(
      true,
    );
    expect(
      checkVisible(northManager, { fromBranch: { id: south }, toBranch: { id: east } }).isErr(),
    ).toBe(true);
  });

  test("only the destination accepts, and only pending transfers", () => {
    expect(checkCanAccept(northManager, { toBranchId: north, status: "pending" }).isOk()).toBe(
      true,
    );
    expect(
      checkCanAccept(northManager, { toBranchId: south, status: "pending" }).unwrapErr().message,
    ).toBe("This user cannot accept this transfer");
    expect(checkCanAccept(admin, { toBranchId: south, status: "accepted" }).unwrapErr().code).toBe(
      "TRANSFER_ALREADY_ACCEPTED",
    );
  });

  test("only the source cancels, and only pending transfers", () => {
    expect(checkCanCancel(northManager, { fromBranchId: north, status: "pending" }).isOk()).toBe(
      true,
    );
    expect(
      checkCanCancel(northManager, { fromBranchId: south, status: "pending" }).unwrapErr().message,
    ).toBe("This user cannot cancel this transfer");
    expect(
      checkCanCancel(admin, { fromBranchId: south, status: "cancelled" }).unwrapErr().code,
    ).toBe("TRANSFER_NOT_PENDING");
  });
});
