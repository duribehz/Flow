import { useState } from "react";
import { Plus, RefreshCw, Wallet } from "lucide-react";

import { useGetBranches } from "@/api/generated/branches/branches";
import { deleteExpensesExpenseId, useGetExpenses } from "@/api/generated/expenses/expenses";
import type { Expense } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { TableCard, TableToolbar } from "@/components/operational/data-table";
import { DeleteColumnHead, DeleteRowCell } from "@/components/operational/delete-row-button";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/operational-format";
import { ExpenseDialog } from "./expense-dialog";

const COLUMNS = 5;

export function ExpensesPage() {
  const [branchId, setBranchId] = useState("");
  const [dialog, setDialog] = useState<{ expense?: Expense } | undefined>();
  const branchesQuery = useGetBranches<ApiError>();
  const expensesQuery = useGetExpenses<ApiError>(branchId ? { branchId } : undefined);
  const branches = branchesQuery.data?.data.data ?? [];
  const expenses = expensesQuery.data?.status === 200 ? expensesQuery.data.data.data : [];
  const isLoading = branchesQuery.isLoading || expensesQuery.isLoading;
  const error = branchesQuery.error ?? expensesQuery.error;
  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);

  function openExpense(expense: Expense) {
    setDialog({ expense });
  }

  return (
    <PageFrame>
      <PageHeader
        title="Gastos"
        description="Registra compras fuera del surtido, como muebles, equipo o reparaciones."
        actions={
          <Button onClick={() => setDialog({})}>
            <Plus /> Registrar gasto
          </Button>
        }
      />

      <TableToolbar>
        <Select
          value={branchId || "all"}
          onValueChange={(value) => setBranchId(!value || value === "all" ? "" : value)}
        >
          <SelectTrigger className="h-9" aria-label="Sucursal">
            <SelectValue>
              {branchId
                ? (branches.find((branch) => branch.id === branchId)?.name ?? "Sucursal")
                : "Todas las sucursales"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las sucursales</SelectItem>
            {branches.map((branch) => (
              <SelectItem key={branch.id} value={branch.id}>
                {branch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!isLoading && !error && expenses.length > 0 && (
          <p className="ml-auto text-sm text-muted-foreground">
            Total: <span className="font-semibold text-foreground">{formatMoney(total)}</span>
          </p>
        )}
      </TableToolbar>

      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Concepto</TableHead>
              <TableHead className="hidden md:table-cell">Sucursal</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <DeleteColumnHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLUMNS} className="h-32 text-center text-muted-foreground">
                  Cargando gastos…
                </TableCell>
              </TableRow>
            )}
            {!isLoading && error && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLUMNS} className="p-6">
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <RefreshCw />
                      </EmptyMedia>
                      <EmptyTitle>No pudimos cargar los gastos</EmptyTitle>
                      <EmptyDescription>
                        Verifica tu conexión e inténtalo de nuevo.
                      </EmptyDescription>
                    </EmptyHeader>
                    <Button
                      variant="outline"
                      onClick={() =>
                        void Promise.all([branchesQuery.mutate(), expensesQuery.mutate()])
                      }
                    >
                      Intentar de nuevo
                    </Button>
                  </Empty>
                </TableCell>
              </TableRow>
            )}
            {!isLoading && !error && expenses.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLUMNS} className="p-6">
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Wallet />
                      </EmptyMedia>
                      <EmptyTitle>No hay gastos</EmptyTitle>
                      <EmptyDescription>
                        {branchId
                          ? "Esta sucursal todavía no tiene gastos registrados."
                          : "Los gastos que registres aparecerán aquí."}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            )}
            {!isLoading &&
              !error &&
              expenses.map((expense) => (
                <TableRow
                  key={expense.id}
                  tabIndex={0}
                  aria-label={`Editar gasto ${expense.concept}`}
                  className="cursor-pointer"
                  onClick={() => openExpense(expense)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openExpense(expense);
                    }
                  }}
                >
                  <TableCell className="whitespace-nowrap">
                    {formatDate(expense.expenseDate)}
                  </TableCell>
                  <TableCell className="font-medium">
                    {expense.concept}
                    <span className="block text-xs font-normal text-muted-foreground md:hidden">
                      {expense.branch.name}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{expense.branch.name}</TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    {formatMoney(expense.amount)}
                  </TableCell>
                  <DeleteRowCell
                    label={`Borrar gasto ${expense.concept}`}
                    title={`¿Borrar el gasto "${expense.concept}"?`}
                    description="Se borrará el gasto."
                    onDelete={async () => {
                      await deleteExpensesExpenseId(expense.id);
                      await expensesQuery.mutate();
                    }}
                  />
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </TableCard>

      {dialog && (
        <ExpenseDialog
          expense={dialog.expense}
          branches={branches}
          defaultBranchId={branchId || undefined}
          onClose={() => setDialog(undefined)}
          onSaved={() => expensesQuery.mutate()}
        />
      )}
    </PageFrame>
  );
}
