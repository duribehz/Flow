import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";

import { patchExpensesExpenseId, postExpenses } from "@/api/generated/expenses/expenses";
import type { Expense } from "@/api/generated/models";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/api-error";
import { parseMoneyToCents, todayIsoDate } from "@/lib/operational-format";
import { useFormChanged } from "@/lib/use-form-changed";

const fieldClassName =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** Registers a new expense, or edits `expense` when given. */
export function ExpenseDialog({
  expense,
  branches,
  defaultBranchId,
  onClose,
  onSaved,
}: {
  expense?: Expense;
  branches: Array<{ id: string; name: string }>;
  defaultBranchId?: string;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const formChange = useFormChanged();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = Boolean(expense);

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const form = new FormData(event.currentTarget);
    const amount = parseMoneyToCents(String(form.get("amount") ?? ""));
    if (amount === null) {
      setError("Escribe un monto válido, por ejemplo 4500 o 4500.50.");
      return;
    }
    const input = {
      concept: String(form.get("concept") ?? "").trim(),
      amount,
      expenseDate: String(form.get("expenseDate") ?? ""),
      branchId: String(form.get("branchId") ?? ""),
    };

    setIsSaving(true);
    try {
      if (expense) await patchExpensesExpenseId(expense.id, input);
      else await postExpenses(input);
      await onSaved();
      onClose();
    } catch (cause) {
      setError(
        getApiErrorMessage(
          cause,
          {
            VALIDATION_ERROR: "Revisa los datos e inténtalo de nuevo.",
            BRANCH_NOT_FOUND: "La sucursal ya no existe.",
            EXPENSE_NOT_FOUND: "Este gasto ya fue borrado.",
          },
          "No pudimos guardar el gasto. Inténtalo de nuevo.",
        ),
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="expense-dialog-title"
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-md rounded-xl bg-background p-0 text-foreground shadow-xl ring-1 ring-foreground/10 backdrop:bg-black/10 backdrop:backdrop-blur-xs"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
    >
      <div className="flex items-start justify-between border-b px-6 py-5">
        <div>
          <h2 id="expense-dialog-title" className="text-xl font-semibold">
            {isEditing ? "Editar gasto" : "Registrar gasto"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compras fuera del surtido, como muebles o reparaciones.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          disabled={isSaving}
          onClick={onClose}
        >
          <X />
        </Button>
      </div>

      <form {...formChange.formProps} onSubmit={handleSubmit} className="space-y-5 p-6">
        <div>
          <label htmlFor="expense-concept" className="mb-2 block text-sm font-medium">
            Concepto
          </label>
          <Input
            id="expense-concept"
            name="concept"
            required
            maxLength={300}
            autoFocus
            defaultValue={expense?.concept}
            placeholder="Ej. Sillas para la terraza"
            className="h-11"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="expense-amount" className="mb-2 block text-sm font-medium">
              Monto
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                $
              </span>
              <Input
                id="expense-amount"
                name="amount"
                required
                inputMode="decimal"
                defaultValue={expense ? (expense.amount / 100).toFixed(2) : undefined}
                placeholder="0.00"
                className="h-11 pl-7"
              />
            </div>
          </div>
          <div>
            <label htmlFor="expense-date" className="mb-2 block text-sm font-medium">
              Fecha
            </label>
            <Input
              id="expense-date"
              name="expenseDate"
              type="date"
              required
              defaultValue={expense?.expenseDate ?? todayIsoDate()}
              className="h-11"
            />
          </div>
        </div>

        <div>
          <label htmlFor="expense-branch" className="mb-2 block text-sm font-medium">
            Sucursal
          </label>
          <select
            id="expense-branch"
            name="branchId"
            required
            defaultValue={expense?.branch.id ?? defaultBranchId ?? ""}
            className={fieldClassName}
          >
            <option value="" disabled>
              Selecciona una sucursal
            </option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            disabled={isSaving}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button type="submit" className="h-10 px-4" disabled={!formChange.changed || isSaving}>
            {isSaving ? "Guardando..." : isEditing ? "Guardar cambios" : "Registrar gasto"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
