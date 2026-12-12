import { describe, expect, test } from "bun:test";

import { branchForRole, checkCanDeactivate, checkCanDelete } from "../entities/user.js";

const branchId = "20000000-0000-4000-8000-000000000001";

describe("branchForRole", () => {
  test("keeps a manager's branch unless a new one is given", () => {
    expect(branchForRole("manager", undefined, branchId).unwrap()).toBe(branchId);
    expect(branchForRole("manager", "other", branchId).unwrap()).toBe("other");
  });

  test("requires a branch for a manager", () => {
    expect(branchForRole("manager", null, branchId).unwrapErr().code).toBe(
      "MANAGER_BRANCH_REQUIRED",
    );
  });

  test("gives no branch to anyone else", () => {
    expect(branchForRole("admin", branchId, branchId).unwrap()).toBeNull();
  });
});

describe("user protection", () => {
  const target = { id: "target", role: "admin" as const, active: true };

  test("no one deactivates or deletes themselves", () => {
    expect(checkCanDeactivate("target", target).unwrapErr().code).toBe("CANNOT_DEACTIVATE_SELF");
    expect(checkCanDelete("target", target).unwrapErr().code).toBe("CANNOT_DELETE_SELF");
  });

  test("the super admin is protected", () => {
    const superAdmin = { ...target, role: "super_admin" as const, active: false };
    expect(checkCanDeactivate("actor", superAdmin).unwrapErr().code).toBe("SUPER_ADMIN_PROTECTED");
    expect(checkCanDelete("actor", superAdmin).unwrapErr().code).toBe("SUPER_ADMIN_PROTECTED");
  });

  test("a user is deactivated before being deleted", () => {
    expect(checkCanDelete("actor", target).unwrapErr().code).toBe("USER_STILL_ACTIVE");
    expect(checkCanDelete("actor", { ...target, active: false }).isOk()).toBe(true);
  });
});
