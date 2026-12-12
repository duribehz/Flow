import { describe, expect, test } from "bun:test";

import { checkBranchAccess } from "../entities/branch.js";

const branchId = "10000000-0000-4000-8000-000000000001";
const otherBranchId = "10000000-0000-4000-8000-000000000002";

describe("branch access", () => {
  test("limits managers to their assigned branch", () => {
    expect(checkBranchAccess({ role: "manager", branchId }, branchId).isOk()).toBe(true);
    expect(
      checkBranchAccess({ role: "manager", branchId }, otherBranchId).unwrapErr(),
    ).toMatchObject({
      code: "BRANCH_ACCESS_DENIED",
      kind: "forbidden",
      message: "This user cannot access another branch",
    });
    expect(checkBranchAccess({ role: "manager", branchId: null }, branchId).isErr()).toBe(true);
    expect(checkBranchAccess({ role: "admin", branchId: null }, otherBranchId).isOk()).toBe(true);
  });
});
