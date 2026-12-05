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
          <SummaryCards summary={summary} />
          {summary.expensesTotal === 0 && summary.merchandiseTotal === 0 ? (
            <Card className="p-6">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ChartNoAxesCombined />
                  </EmptyMedia>
                  <EmptyTitle>Sin movimientos en este periodo</EmptyTitle>
                  <EmptyDescription>
                    No hay gastos registrados ni mercancía recibida entre {formatDate(summary.from)}{" "}
                    y {formatDate(summary.to)}.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <UsagePurposeCard summary={summary} />
                <BranchCard summary={summary} />
              </div>
              <DailyCard summary={summary} />
            </>
          )}
        </div>
      )}
    </PageFrame>
  );
}

function SummaryCards({ summary }: { summary: AnalyticsSummary }) {
  const days = summary.byDay.length || 1;
  const cards = [
    {
      label: "Total de gastos",
      value: formatMoney(summary.expensesTotal),
      detail: `${summary.expensesCount} ${summary.expensesCount === 1 ? "registro" : "registros"} en Gastos`,
    },
    {
      label: "Mercancía recibida",
      value: formatMoney(summary.merchandiseTotal),
      detail: "Recepciones completadas a precio de compra",
    },
    {
      label: "Gasto promedio por día",
      value: formatMoney(Math.round(summary.expensesTotal / days)),
      detail: `${days} ${days === 1 ? "día" : "días"} en el periodo`,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map((card) => (
        <Card key={card.label} className="gap-1 p-5">
          <p className="text-sm text-muted-foreground">{card.label}</p>
          <p className="text-2xl font-semibold tabular-nums">{card.value}</p>
          <p className="text-xs text-muted-foreground">{card.detail}</p>
        </Card>
      ))}
    </div>
  );
}

function UsagePurposeCard({ summary }: { summary: AnalyticsSummary }) {
  const max = Math.max(...summary.byUsagePurpose.map((row) => row.amount), 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Gasto por propósito de uso</CardTitle>
        <CardDescription>Mercancía recibida, según el propósito del pedido.</CardDescription>
      </CardHeader>
      <CardContent>
        {summary.byUsagePurpose.length === 0 ? (
          <p className="text-sm text-muted-foreground">No se recibió mercancía en este periodo.</p>
        ) : (
          <ul className="space-y-4">
            {summary.byUsagePurpose.map((row) => (
              <li key={row.id ?? "none"}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{row.name}</span>
                  <span className="tabular-nums">
                    {formatMoney(row.amount)}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {percent(row.amount, summary.merchandiseTotal)}
                    </span>
                  </span>
                </div>
                <Bar value={row.amount} max={max} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function BranchCard({ summary }: { summary: AnalyticsSummary }) {
  const max = Math.max(...summary.byBranch.map((row) => row.expenses + row.merchandise), 1);

  return (
    <Card className="gap-0 overflow-hidden pb-0">
      <CardHeader className="pb-4">
        <CardTitle>Gasto por sucursal</CardTitle>
        <CardDescription>Mercancía recibida y otros gastos de cada sucursal.</CardDescription>
      </CardHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Sucursal</TableHead>
            <TableHead className="text-right">Mercancía</TableHead>
            <TableHead className="text-right">Gastos</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summary.byBranch.map((row) => {
            const total = row.expenses + row.merchandise;
            return (
              <TableRow key={row.id} className="hover:bg-transparent">
                <TableCell className="font-medium">
                  {row.name}
                  <Bar value={total} max={max} className="mt-1.5 max-w-40" />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(row.merchandise)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(row.expenses)}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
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
  const max = Math.max(...summary.byDay.map((day) => day.expenses + day.merchandise), 1);
  const labelEvery = Math.ceil(summary.byDay.length / 10);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Gasto por día</CardTitle>
        <CardDescription className="flex flex-wrap gap-4">
          <Legend className="bg-primary" label="Mercancía recibida" />
          <Legend className="bg-primary/35" label="Otros gastos" />
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div
            className="flex h-48 items-end gap-1"
            style={{ minWidth: `${summary.byDay.length * 14}px` }}
          >
            {summary.byDay.map((day) => {
              const total = day.expenses + day.merchandise;
              return (
                <div
                  key={day.date}
                  title={`${formatDate(day.date)}\nMercancía: ${formatMoney(day.merchandise)}\nOtros gastos: ${formatMoney(day.expenses)}`}
                  className="flex h-full min-w-2 flex-1 flex-col justify-end rounded-sm hover:bg-muted"
                >
                  {total > 0 && (
                    <div
                      className="flex flex-col overflow-hidden rounded-sm"
                      style={{ height: `${Math.max((total / max) * 100, 2)}%` }}
                    >
                      <div className="bg-primary/35" style={{ flexGrow: day.expenses }} />
                      <div className="bg-primary" style={{ flexGrow: day.merchandise }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div
            className="mt-2 flex gap-1 text-[11px] text-muted-foreground"
            style={{ minWidth: `${summary.byDay.length * 14}px` }}
          >
            {summary.byDay.map((day, index) => (
              <span key={day.date} className="min-w-2 flex-1 text-center whitespace-nowrap">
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

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("size-2.5 rounded-sm", className)} />
      {label}
    </span>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando estadísticas">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((index) => (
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
