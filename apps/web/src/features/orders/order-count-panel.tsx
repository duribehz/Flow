import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ExternalLink, Loader2, Plus, Search, X } from "lucide-react";

import {
  useGetInventoryCountsCountId,
  useGetInventoryDaysDayId,
} from "@/api/generated/inventory/inventory";
import type { Supply } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { StatusBadge } from "@/components/operational/status-badge";
import {
  matchesSupplyFilters,
  SupplyFilters,
  useSupplyFilters,
} from "@/components/operational/supply-filters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatStoredQuantity } from "@/lib/operational-format";
import { formatEntryQuantity, supplyUnitOptions } from "@/lib/supply-units";

/**
 * The inventory count an order was raised from, shown beside the order. On large screens it
 * sits as a right-hand column (split view); on small screens it covers the page like a sheet.
 */
export function OrderCountPanel({
  countId,
  supplies,
  orderedSupplyIds,
  canAdd,
  onAdd,
  onClose,
}: {
  countId: string;
  supplies: Supply[];
  /** Supplies already in the order, marked in the list. */
  orderedSupplyIds: Set<string>;
  canAdd: boolean;
  onAdd: (supplyId: string) => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const countQuery = useGetInventoryCountsCountId<ApiError>(countId);
  const count = countQuery.data?.status === 200 ? countQuery.data.data.data : undefined;
  const dayQuery = useGetInventoryDaysDayId<ApiError>(count?.inventoryDayId ?? "", {
    swr: { enabled: Boolean(count) },
  });
  const day = dayQuery.data?.status === 200 ? dayQuery.data.data.data : undefined;
  const [search, setSearch] = useState("");
  const filters = useSupplyFilters();

  const supplyById = new Map(supplies.map((supply) => [supply.id, supply]));
  const countSupplies = (count?.items ?? []).flatMap((item) => {
    const supply = supplyById.get(item.supplyId);
    return supply ? [supply] : [];
  });
  const normalizedSearch = search.trim().toLowerCase();
  const visibleItems = (count?.items ?? []).filter((item) => {
    const supply = supplyById.get(item.supplyId);
    if (!matchesSupplyFilters(supply, filters.value)) return false;
    if (!normalizedSearch) return true;
    return `${supply?.name ?? ""} ${supply?.sku ?? ""}`.toLowerCase().includes(normalizedSearch);
  });

  return (
    <aside
      aria-label="Existencias asociadas al pedido"
      className="fixed inset-0 z-[60] flex flex-col bg-background lg:inset-auto lg:top-16 lg:right-0 lg:bottom-0 lg:z-30 lg:w-[440px] lg:border-l"
    >
      <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Existencias</h2>
            {count && <StatusBadge status={count.status} />}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {day ? `Fecha operativa ${formatDate(day.businessDate)}` : "Existencia del pedido"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Abrir existencias en su página"
            title="Abrir en su página"
            onClick={() => void navigate({ to: "/inventory/counts/$countId", params: { countId } })}
          >
            <ExternalLink />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Cerrar existencias" onClick={onClose}>
            <X />
          </Button>
        </div>
      </div>

      <div className="space-y-2 border-b px-5 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar en existencias"
            placeholder="Buscar por nombre o SKU"
            className="h-9 pl-8"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </div>
        <SupplyFilters supplies={countSupplies} value={filters.value} onChange={filters.setValue} />
      </div>

      <div className="flex-1 overflow-y-auto">
        {count && count.requestedSupplyIds.length > 0 && (
          <section
            aria-labelledby="panel-requested-title"
            className="border-b bg-amber-50/60 px-5 py-3"
          >
            <h3
              id="panel-requested-title"
              className="text-xs font-semibold tracking-wide text-amber-900 uppercase"
            >
              Se necesitan ({count.requestedSupplyIds.length})
            </h3>
            <ul className="mt-2 space-y-1">
              {count.requestedSupplyIds.map((supplyId) => {
                const supply = supplyById.get(supplyId);
                const inOrder = orderedSupplyIds.has(supplyId);
                return (
                  <li key={supplyId} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">
                        {supply?.name ?? "Artículo no disponible"}
                      </span>
                      {inOrder && (
                        <span className="text-xs font-medium text-emerald-700"> · En pedido</span>
                      )}
                    </span>
                    {canAdd && supply?.active && (
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Agregar ${supply.name} al pedido`}
                        title="Agregar al pedido"
                        onClick={() => onAdd(supplyId)}
                      >
                        <Plus />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {countQuery.isLoading && (
          <p className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Cargando existencias...
          </p>
        )}
        {!countQuery.isLoading && (countQuery.error || !count) && (
          <div className="p-8 text-center text-sm">
            <p className="font-medium">No pudimos cargar las existencias.</p>
            <Button variant="outline" className="mt-3" onClick={() => void countQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </div>
        )}
        {count && visibleItems.length === 0 && (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {count.items.length === 0
              ? "Estas existencias no tienen artículos."
              : "Ningún artículo coincide con la búsqueda y los filtros."}
          </p>
        )}
        {count && visibleItems.length > 0 && (
          <ul className="divide-y">
            {visibleItems.map((item) => {
              const supply = supplyById.get(item.supplyId);
              const unit = supply?.unit.symbol ?? "";
              const inOrder = orderedSupplyIds.has(item.supplyId);
              return (
                <li key={item.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {supply?.name ?? "Artículo no disponible"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {supply ? `${supply.sku} · ${supply.category.name}` : item.supplyId}
                      {inOrder && (
                        <span className="font-medium text-emerald-700"> · En pedido</span>
                      )}
                    </p>
                    <dl className="mt-1.5 flex gap-4 text-xs">
                      <Quantity label="Apertura" value={item.openingQuantity} unit={unit} />
                      <Quantity label="Recibido" value={item.receivedQuantity} unit={unit} />
                      <Quantity
                        label="Cierre"
                        value={item.closingQuantity}
                        unit={unit}
                        text={
                          item.closingQuantity === null
                            ? undefined
                            : formatEntryQuantity(
                                item.closingQuantity,
                                item,
                                supplyUnitOptions(supply),
                              )
                        }
                        strong
                      />
                    </dl>
                  </div>
                  {canAdd && supply?.active && (
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Agregar ${supply.name} al pedido`}
                      title="Agregar al pedido"
                      onClick={() => onAdd(item.supplyId)}
                    >
                      <Plus />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}

function Quantity({
  label,
  value,
  unit,
  text,
  strong = false,
}: {
  label: string;
  value: number | null;
  unit: string;
  /** Overrides the formatted quantity, e.g. to show the unit it was captured in. */
  text?: string;
  strong?: boolean;
}) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`tabular-nums ${strong ? "font-semibold" : ""}`}>
        {value === null ? "—" : (text ?? `${formatStoredQuantity(value)} ${unit}`)}
      </dd>
    </div>
  );
}
