import { Err, Ok, type Result } from "oxide.ts";

const MAX_CONCEPT_LENGTH = 300;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A one-off purchase outside the supply flow (furniture, repairs...). Amount in cents. */
export type Expense = {
  id: string;
  concept: string;
  amount: number;
  /** The day it was spent, as YYYY-MM-DD. */
  expenseDate: string;
  branchId: string;
  createdBy: string;
  createdAt: Date;
};

/** An expense as it is listed: with the branch's name and who registered it. */
export type ExpenseDetail = Omit<Expense, "branchId" | "createdBy"> & {
  branch: { id: string; name: string };
  createdBy: { id: string; userName: string };
};

export type NewExpense = Pick<
  Expense,
  "concept" | "amount" | "expenseDate" | "branchId" | "createdBy"
>;

export type ExpenseChanges = Partial<
  Pick<Expense, "concept" | "amount" | "expenseDate" | "branchId">
>;

// Rules: an expense has a concept of 1 to 300 characters (trimmed), an amount of 0 or more
// whole cents, and a calendar date.

export class InvalidExpenseConceptError extends Error {
  readonly code = "INVALID_EXPENSE_CONCEPT";
  readonly kind = "invalid";
  constructor() {
    super(`Expense concept must have between 1 and ${MAX_CONCEPT_LENGTH} characters`);
  }
}

export class InvalidExpenseAmountError extends Error {
  readonly code = "INVALID_EXPENSE_AMOUNT";
  readonly kind = "invalid";
  constructor() {
    super("Expense amount must be a whole number of cents, 0 or more");
  }
}

export class InvalidExpenseDateError extends Error {
  readonly code = "INVALID_EXPENSE_DATE";
  readonly kind = "invalid";
  constructor() {
    super("Expense date must be a calendar date (YYYY-MM-DD)");
  }
}

export type ExpenseRuleError =
  | InvalidExpenseConceptError
  | InvalidExpenseAmountError
  | InvalidExpenseDateError;

export function createExpense(data: NewExpense): Result<NewExpense, ExpenseRuleError> {
  const checked = checkChanges(data);
  if (checked.isErr()) return checked;
  return Ok({ ...data, ...checked.unwrap() });
}

/** Checks the fields being changed; undefined ones are left out. */
export function changeExpense(changes: ExpenseChanges): Result<ExpenseChanges, ExpenseRuleError> {
  const defined = Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  ) as ExpenseChanges;
  return checkChanges(defined);
}

function checkChanges<T extends ExpenseChanges>(changes: T): Result<T, ExpenseRuleError> {
  const checked = { ...changes };

  if (checked.concept !== undefined) {
    checked.concept = checked.concept.trim();
    if (checked.concept.length === 0 || checked.concept.length > MAX_CONCEPT_LENGTH) {
      return Err(new InvalidExpenseConceptError());
    }
  }
  if (
    checked.amount !== undefined &&
    !(Number.isSafeInteger(checked.amount) && checked.amount >= 0)
  ) {
    return Err(new InvalidExpenseAmountError());
  }
  if (checked.expenseDate !== undefined && !isCalendarDate(checked.expenseDate)) {
    return Err(new InvalidExpenseDateError());
  }

  return Ok(checked);
}

function isCalendarDate(value: string) {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
