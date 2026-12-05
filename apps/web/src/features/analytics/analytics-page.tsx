import { useState } from "react";
import { ChartNoAxesCombined, RefreshCw } from "lucide-react";

import { useGetAnalyticsSummary } from "@/api/generated/analytics/analytics";
import { useGetBranches } from "@/api/generated/branches/branches";
import type { AnalyticsSummary } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { TableToolbar } from "@/components/operational/data-table";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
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
import { cn } from "@/lib/utils";
import { formatDate, formatMoney, todayIsoDate } from "@/lib/operational-format";

type Range = { from: string; to: string };

function shiftDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const presets: Array<{ label: string; range: () => Range }> = [
  { label: "Hoy", range: () => ({ from: todayIsoDate(), to: todayIsoDate() }) },
  {
    label: "Últimos 7 días",
    range: () => ({ from: shiftDays(todayIsoDate(), -6), to: todayIsoDate() }),
  },
  {
    label: "Este mes",
    range: () => ({ from: `${todayIsoDate().slice(0, 8)}01`, to: todayIsoDate() }),
  },
  {
    label: "Mes pasado",
    range: () => {
      const firstOfMonth = `${todayIsoDate().slice(0, 8)}01`;
      const to = shiftDays(firstOfMonth, -1);
      return { from: `${to.slice(0, 8)}01`, to };
    },
  },
];

const DEFAULT_PRESET = "Este mes";

export function AnalyticsPage() {
  const [range, setRange] = useState<Range>(() =>
    presets.find((preset) => preset.label === DEFAULT_PRESET)!.range(),
  );
  const [branchId, setBranchId] = useState("");
  const isValidRange = Boolean(range.from && range.to && range.from <= range.to);
  const branchesQuery = useGetBranches<ApiError>();
  const summaryQuery = useGetAnalyticsSummary<ApiError>(
    { ...range, ...(branchId ? { branchId } : {}) },
    { swr: { enabled: isValidRange, keepPreviousData: true } },
  );
  const branches = branchesQuery.data?.data.data ?? [];
  const summary = summaryQuery.data?.status === 200 ? summaryQuery.data.data.data : undefined;
  const activePreset = presets.find((preset) => {
    const presetRange = preset.range();
    return presetRange.from === range.from && presetRange.to === range.to;
  })?.label;

  return (
    <PageFrame>
      <PageHeader
        title="Analítica"
        description="Consulta cuánto se gastó en un periodo, en qué y en qué sucursal."
      />

      <TableToolbar>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <Button
              key={preset.label}
              size="sm"
              variant={activePreset === preset.label ? "secondary" : "outline"}
              aria-pressed={activePreset === preset.label}
              onClick={() => setRange(preset.range())}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label="Desde"
            value={range.from}
            max={range.to || undefined}
            onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))}
            className="h-9 w-auto"
          />
          <span className="text-sm text-muted-foreground">a</span>
          <Input
            type="date"
            aria-label="Hasta"
            value={range.to}
            min={range.from || undefined}
            onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))}
            className="h-9 w-auto"
          />
        </div>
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
      </TableToolbar>

      {!isValidRange ? (
        <Card className="p-6">
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Revisa las fechas</EmptyTitle>
              <EmptyDescription>La fecha inicial debe ser anterior a la final.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : summaryQuery.error && !summary ? (
        <Card className="p-6">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RefreshCw />
              </EmptyMedia>
              <EmptyTitle>No pudimos cargar las estadísticas</EmptyTitle>
              <EmptyDescription>
                {summaryQuery.error.status === 400
                  ? "El periodo puede abarcar como máximo un año."
                  : "Verifica tu conexión e inténtalo de nuevo."}
              </EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" onClick={() => void summaryQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </Empty>
        </Card>
      ) : !summary ? (
        <LoadingState />
      ) : (
        <div
          className={cn("space-y-4 transition-opacity", summaryQuery.isValidating && "opacity-60")}
        >
          <SupplySpendingCards summary={summary} />
          {summary.expensesTotal === 0 && summary.merchandiseTotal === 0 ? (
            <Card className="p-6">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ChartNoAxesCombined />
                  </EmptyMedia>
                  <EmptyTitle>Sin movimientos en este periodo</EmptyTitle>
                  <EmptyDescription>
                    No se recibieron insumos ni se registraron gastos entre{" "}
                    {formatDate(summary.from)} y {formatDate(summary.to)}.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          ) : (
            <>
              <UsagePurposeCards summary={summary} />
              <div className="grid gap-4 lg:grid-cols-2">
                <BranchCard summary={summary} />
                <DailyCard summary={summary} />
              </div>
              <OtherExpensesCard summary={summary} />
            </>
          )}
        </div>
      )}
    </PageFrame>
  );
}

function StatCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="gap-1 p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </Card>
  );
}

/** The main question: how much is spent on supplies. */
function SupplySpendingCards({ summary }: { summary: AnalyticsSummary }) {
  const days = summary.byDay.length || 1;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <StatCard
        label="Gasto de insumos"
        value={formatMoney(summary.merchandiseTotal)}
        detail="Lo recibido de los pedidos, a precio de compra"
      />
      <StatCard
        label="Gasto de insumos promedio por día"
        value={formatMoney(Math.round(summary.merchandiseTotal / days))}
        detail={`${days} ${days === 1 ? "día" : "días"} en el periodo`}
      />
    </div>
  );
}

function UsagePurposeCards({ summary }: { summary: AnalyticsSummary }) {
  return (
    <section aria-labelledby="usage-purpose-title" className="space-y-2">
      <h2 id="usage-purpose-title" className="text-base font-semibold">
        Gasto de insumos por propósito de uso
      </h2>
      {summary.byUsagePurpose.length === 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">
          No se recibieron insumos en este periodo.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summary.byUsagePurpose.map((row) => (
            <Card key={row.id ?? "none"} className="gap-2 p-5">
              <p className="text-sm font-medium text-muted-foreground">{row.name}</p>
              <p className="text-2xl font-semibold tabular-nums">{formatMoney(row.amount)}</p>
              <div className="flex items-center gap-2">
                <Bar value={row.amount} max={summary.merchandiseTotal} className="flex-1" />
                <span className="text-xs text-muted-foreground tabular-nums">
                  {percent(row.amount, summary.merchandiseTotal)}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

/** Lowest priority: the one-off purchases from the Gastos module. */
function OtherExpensesCard({ summary }: { summary: AnalyticsSummary }) {
  return (
    <section aria-labelledby="other-expenses-title" className="space-y-2">
      <h2 id="other-expenses-title" className="text-base font-semibold">
        Otros gastos
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Total de gastos"
          value={formatMoney(summary.expensesTotal)}
          detail={`${summary.expensesCount} ${summary.expensesCount === 1 ? "registro" : "registros"} en Gastos (muebles, reparaciones…)`}
        />
      </div>
    </section>
  );
}

function BranchCard({ summary }: { summary: AnalyticsSummary }) {
  const max = Math.max(...summary.byBranch.map((row) => row.merchandise), 1);

  return (
    <Card className="gap-0 overflow-hidden pb-0">
      <CardHeader className="pb-4">
        <CardTitle>Gasto por sucursal</CardTitle>
        <CardDescription>Gasto de insumos y otros gastos de cada sucursal.</CardDescription>
      </CardHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Sucursal</TableHead>
            <TableHead className="text-right">Insumos</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Otros gastos</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summary.byBranch.map((row) => {
            const total = row.expenses + row.merchandise;
            return (
              <TableRow key={row.id} className="hover:bg-transparent">
                <TableCell className="font-medium">
                  {row.name}
                  <Bar value={row.merchandise} max={max} className="mt-1.5 max-w-40" />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(row.merchandise)}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">
                  {formatMoney(row.expenses)}
                </TableCell>
                <TableCell className="hidden text-right font-medium tabular-nums sm:table-cell">
                  {formatMoney(total)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function DailyCard({ summary }: { summary: AnalyticsSummary }) {
  const max = Math.max(...summary.byDay.map((day) => day.merchandise), 1);
  const labelEvery = Math.ceil(summary.byDay.length / 10);
  // Up to two months fit the card; longer ranges scroll sideways.
  const minWidth = summary.byDay.length > 62 ? `${summary.byDay.length * 6}px` : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Gasto de insumos por día</CardTitle>
        <CardDescription>Pasa el cursor sobre una barra para ver el monto.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div className="flex h-48 items-end gap-0.5" style={{ minWidth }}>
            {summary.byDay.map((day) => (
              <div
                key={day.date}
                title={`${formatDate(day.date)}: ${formatMoney(day.merchandise)}`}
                className="flex h-full min-w-0.5 flex-1 flex-col justify-end rounded-sm hover:bg-muted"
              >
                {day.merchandise > 0 && (
                  <div
                    className="rounded-sm bg-primary"
                    style={{ height: `${Math.max((day.merchandise / max) * 100, 2)}%` }}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-0.5 text-[11px] text-muted-foreground" style={{ minWidth }}>
            {summary.byDay.map((day, index) => (
              <span key={day.date} className="min-w-0.5 flex-1 text-center whitespace-nowrap">
                {index % labelEvery === 0 ? Number(day.date.slice(8)) : ""}
              </span>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Bar({ value, max, className }: { value: number; max: number; className?: string }) {
  return (
    <div className={cn("h-2 rounded-full bg-muted", className)}>
      <div
        className="h-full rounded-full bg-primary"
        style={{ width: `${Math.max((value / max) * 100, value > 0 ? 2 : 0)}%` }}
      />
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando estadísticas">
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((index) => (
          <Card key={index} className="h-[106px] animate-pulse bg-muted/50" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="h-64 animate-pulse bg-muted/50" />
        <Card className="h-64 animate-pulse bg-muted/50" />
      </div>
    </div>
  );
}

function percent(value: number, total: number) {
  if (total <= 0) return "";
  return `${Math.round((value / total) * 100)}%`;
}
