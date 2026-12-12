/** Errors more than one expense use case returns. */

export class ExpenseNotFoundError extends Error {
  readonly code = "EXPENSE_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Expense not found");
  }
}

export class ExpenseBranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}
