import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, ClipboardList, Loader2, RefreshCw } from "lucide-react";

import { useGetBranches } from "@/api/generated/branches/branches";
import { useGetAuthMe } from "@/api/generated/authentication/authentication";
import {
  deleteInventoryDaysDayId,
  useGetInventoryCounts,
  useGetInventoryDays,
  usePostInventoryCounts,
  usePostInventoryDays,
} from "@/api/generated/inventory/inventory";
import { ApiError } from "@/api/http-client";
import {
  DeleteColumnHead,
  DeleteRowCell,
  useCanDeleteOperations,
} from "@/components/operational/delete-row-button";
import {
  RowChevron,
  RowChevronHead,
  TableCard,
  TableToolbar,
} from "@/components/operational/data-table";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { StatusBadge } from "@/components/operational/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDate, formatDateTime, todayIsoDate } from "@/lib/operational-format";

export function InventoryPage() {
  const navigate = useNavigate();
  const meQuery = useGetAuthMe<ApiError>();
  const canDelete = useCanDeleteOperations();
  const currentUser = meQuery.data?.status === 200 ? meQuery.data.data.data : undefined;
  const isManager = currentUser?.role === "manager";
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const branchId = isManager ? (currentUser?.branch?.id ?? "") : selectedBranchId;
  const [businessDate, setBusinessDate] = useState(todayIsoDate());
  const [actionError, setActionError] = useState<string>();
  const branchesQuery = useGetBranches<ApiError>();
  const daysQuery = useGetInventoryDays<ApiError>(branchId ? { branchId } : undefined);
  const countsQuery = useGetInventoryCounts<ApiError>(branchId ? { branchId } : undefined);
  const openDay = usePostInventoryDays<ApiError>();
  const createCount = usePostInventoryCounts<ApiError>();

  const branches = branchesQuery.data?.data.data ?? [];
  const days = daysQuery.data?.status === 200 ? daysQuery.data.data.data : [];
  const counts = countsQuery.data?.status === 200 ? countsQuery.data.data.data : [];
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]));
  const countsByDay = new Map(counts.map((count) => [count.inventoryDayId, count]));
  const isLoading = branchesQuery.isLoading || daysQuery.isLoading || countsQuery.isLoading;
  const loadError = branchesQuery.error ?? daysQuery.error ?? countsQuery.error;
  const isStarting = openDay.isMutating || createCount.isMutating;
  async function handleStart() {
    if (!branchId || !businessDate) return;
    setActionError(undefined);

    try {
      const dayResponse = await openDay.trigger({ branchId, businessDate });
      if (dayResponse.status !== 200 && dayResponse.status !== 201) return;

      const day = dayResponse.data.data;
      const refreshedCounts = await countsQuery.mutate();
      let count =
        refreshedCounts?.status === 200
          ? refreshedCounts.data.data.find((candidate) => candidate.inventoryDayId === day.id)
          : undefined;
      if (!count) {
        const countResponse = await createCount.trigger({ inventoryDayId: day.id });
        if (countResponse.status !== 201) return;
        count = countResponse.data.data;
      }

      await Promise.all([daysQuery.mutate(), countsQuery.mutate()]);
      void navigate({ to: "/inventory/counts/$countId", params: { countId: count.id } });
    } catch (error) {
      setActionError(
        getApiErrorMessage(
          error,
          {
            INVENTORY_DAY_CLOSED: "El día operativo ya está cerrado.",
            INVENTORY_COUNT_EXISTS: "Ya existen existencias para este día.",
          },
          "No pudimos preparar las existencias. Inténtalo de nuevo.",
        ),
      );
    }
  }

  function openCount(countId: string) {
    void navigate({ to: "/inventory/counts/$countId", params: { countId } });
  }

  return (
    <PageFrame>
      <PageHeader
        title="Existencias"
        description="Abre el día de una sucursal y continúa sus existencias desde cualquier dispositivo."
        actions={
          <>
            {!isManager && (
              <Button variant="outline" onClick={() => void navigate({ to: "/inventory/review" })}>
                Bandeja de almacén
              </Button>
            )}
            <Button
              disabled={!branchId || !businessDate || isStarting}
              title={branchId ? undefined : "Selecciona una sucursal"}
              onClick={() => void handleStart()}
            >
              {isStarting ? <Loader2 className="animate-spin" /> : <ClipboardList />}
              {isStarting ? "Preparando..." : "Abrir o continuar"}
            </Button>
          </>
        }
      />

      <section aria-label="Días y existencias" className="space-y-4">
        <TableToolbar>
          {isManager ? (
            <p className="flex h-9 items-center rounded-lg border bg-muted/50 px-3 text-sm">
              {currentUser?.branch?.name ?? "Sin sucursal asignada"}
            </p>
          ) : (
            <Select
              value={selectedBranchId || "all"}
              onValueChange={(value) => setSelectedBranchId(!value || value === "all" ? "" : value)}
              disabled={branchesQuery.isLoading}
            >
              <SelectTrigger className="h-9" aria-label="Sucursal">
                <SelectValue>
                  {selectedBranchId
                    ? (branchNames.get(selectedBranchId) ?? "Sucursal")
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
          )}
          <Input
            type="date"
            aria-label="Fecha operativa"
            value={businessDate}
            onChange={(event) => setBusinessDate(event.currentTarget.value)}
            className="h-9 w-auto"
          />
          <Button
            variant="ghost"
            size="lg"
            className="ml-auto"
            disabled={isLoading}
            onClick={() => void Promise.all([daysQuery.mutate(), countsQuery.mutate()])}
          >
            <RefreshCw className={isLoading ? "animate-spin" : ""} /> Actualizar
          </Button>
        </TableToolbar>
        {actionError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {actionError}
          </p>
        )}
        <TableCard>
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead className="hidden md:table-cell">Sucursal</TableHead>
                <TableHead className="hidden sm:table-cell">Día</TableHead>
                <TableHead>Existencias</TableHead>
                {canDelete && <DeleteColumnHead />}
                <RowChevronHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell
                    colSpan={canDelete ? 6 : 5}
                    className="h-40 text-center text-muted-foreground"
                  >
                    <Loader2 className="mx-auto mb-2 animate-spin" /> Cargando actividad...
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && loadError && (
                <TableRow>
                  <TableCell colSpan={canDelete ? 6 : 5} className="h-40 text-center">
                    <p className="font-medium">No pudimos cargar las existencias</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {getApiErrorMessage(
                        loadError,
                        {},
                        "Verifica tu conexión e inténtalo de nuevo.",
                      )}
                    </p>
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && !loadError && days.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={canDelete ? 6 : 5}
                    className="h-44 text-center text-muted-foreground"
                  >
                    <CalendarDays className="mx-auto mb-3 size-7" />
                    No hay días operativos para mostrar.
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                !loadError &&
                days.map((day) => {
                  const count = countsByDay.get(day.id);
                  return (
                    <TableRow
                      key={day.id}
                      tabIndex={count ? 0 : undefined}
                      aria-label={
                        count ? `Abrir existencias del ${formatDate(day.businessDate)}` : undefined
                      }
                      className={count ? "cursor-pointer" : undefined}
                      onClick={count ? () => openCount(count.id) : undefined}
                      onKeyDown={
                        count
                          ? (event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                openCount(count.id);
                              }
                            }
                          : undefined
                      }
                    >
                      <TableCell className="font-medium">{formatDate(day.businessDate)}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        {branchNames.get(day.branchId) ?? "Sucursal no disponible"}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <StatusBadge status={day.status} />
                      </TableCell>
                      <TableCell>
                        {count ? (
                          <StatusBadge status={count.status} />
                        ) : (
                          <>
                            <span className="text-muted-foreground">Sin existencias</span>
                            <span className="block text-xs text-muted-foreground">
                              Abierto {formatDateTime(day.openedAt)}
                            </span>
                          </>
                        )}
                      </TableCell>
                      {canDelete && (
                        <DeleteRowCell
                          label={`Borrar existencias del ${formatDate(day.businessDate)}`}
                          title={`¿Borrar el día ${formatDate(day.businessDate)}?`}
                          description={`Se borrarán el día de ${branchNames.get(day.branchId) ?? "la sucursal"}, sus existencias y todo lo que depende de ellas: pedidos, envíos, recepciones, incidencias y transferencias aceptadas ese día.`}
                          onDelete={async () => {
                            await deleteInventoryDaysDayId(day.id);
                            await Promise.all([daysQuery.mutate(), countsQuery.mutate()]);
                          }}
                        />
                      )}
                      {count ? <RowChevron /> : <TableCell />}
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </TableCard>
      </section>
    </PageFrame>
  );
}
