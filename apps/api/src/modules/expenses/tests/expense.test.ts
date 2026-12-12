import { describe, expect, test } from "bun:test";

import { changeExpense, createExpense } from "../entities/expense.js";

const base = {
  concept: "  Sillas  ",
  amount: 450000,
  expenseDate: "2026-12-05",
  branchId: "branch",
  createdBy: "user",
};

describe("expense rules", () => {
  test("trims the concept", () => {
    expect(createExpense(base).unwrap().concept).toBe("Sillas");
  });

  test("refuses an empty concept, a bad amount or a date that does not exist", () => {
    expect(createExpense({ ...base, concept: " " }).unwrapErr().code).toBe(
      "INVALID_EXPENSE_CONCEPT",
    );
    expect(createExpense({ ...base, amount: 10.5 }).unwrapErr().code).toBe(
      "INVALID_EXPENSE_AMOUNT",
    );
    expect(createExpense({ ...base, expenseDate: "2026-02-30" }).unwrapErr().code).toBe(
      "INVALID_EXPENSE_DATE",
    );
  });

  test("checks only the fields being changed", () => {
    expect(changeExpense({ amount: 1, concept: undefined }).unwrap()).toEqual({ amount: 1 });
  });
});
