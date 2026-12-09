import { useState } from "react";
import { Loader2, Plus, Search, ShoppingBasket, X } from "lucide-react";

import { usePatchInventoryCountsCountId } from "@/api/generated/inventory/inventory";
import type { Supply } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/api-error";

/**
 * "Artículos que se necesitan": the branch picks articles it wants, with no quantities.
 * Each add or remove is saved right away; the list is read-only once the count is sent.
 */
export function RequestedSuppliesSection({
  countId,
  requestedSupplyIds,
  supplies,
  editable,
  onChanged,
}: {
  countId: string;
  requestedSupplyIds: string[];
  supplies: Supply[];
  editable: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const update = usePatchInventoryCountsCountId<ApiError>(countId);
  const [search, setSearch] = useState("");
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState("");
  const supplyById = new Map(supplies.map((supply) => [supply.id, supply]));
  const requested = new Set(requestedSupplyIds);
  const normalizedSearch = search.trim().toLowerCase();
  const matches = normalizedSearch
    ? supplies
        .filter(
          (supply) =>
            supply.active &&
            !requested.has(supply.id) &&
            `${supply.name} ${supply.sku} ${supply.category.name}`
              .toLowerCase()
              .includes(normalizedSearch),
        )
        .slice(0, 30)
    : [];

  async function save(nextIds: string[], supplyId: string) {
    setError("");
    setPendingId(supplyId);
    try {
      await update.trigger({ requestedSupplyIds: nextIds });
      await onChanged();
    } catch (cause) {
      setError(
        getApiErrorMessage(cause, {}, "No pudimos actualizar la lista. Inténtalo de nuevo."),
      );
    } finally {
      setPendingId(undefined);
    }
  }

  if (!editable && requestedSupplyIds.length === 0) return null;

  return (
    <section aria-labelledby="requested-title" className="rounded-2xl border bg-card p-5">
      <div className="flex items-center gap-2">
        <ShoppingBasket className="size-4 text-muted-foreground" />
        <h2 id="requested-title" className="text-sm font-semibold">
          Artículos que se necesitan
        </h2>
        {requestedSupplyIds.length > 0 && (
          <span className="text-xs text-muted-foreground">({requestedSupplyIds.length})</span>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Marca lo que hace falta en la sucursal, sin cantidades. Se verá al levantar el pedido.
      </p>

      {editable && (
        <div data-export-ignore className="mt-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar artículo que se necesita"
              placeholder="Buscar artículo para agregar"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              className="h-10 pl-8"
            />
          </div>
          {normalizedSearch && (
            <ul className="mt-2 max-h-56 max-w-md divide-y overflow-y-auto rounded-lg border bg-background">
              {matches.map((supply) => (
                <li key={supply.id}>
                  <button
                    type="button"
                    disabled={pendingId !== undefined}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-60"
                    onClick={() => {
                      setSearch("");
                      void save([...requestedSupplyIds, supply.id], supply.id);
                    }}
                  >
                    <Plus className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{supply.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {supply.sku} · {supply.category.name}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && (
                <li className="px-3 py-2 text-sm text-muted-foreground">
                  Sin artículos que coincidan o ya están en la lista.
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {requestedSupplyIds.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {requestedSupplyIds.map((supplyId) => {
            const supply = supplyById.get(supplyId);
            const name = supply?.name ?? "Artículo no disponible";
            return (
              <li
                key={supplyId}
                className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 py-1 pr-1 pl-3 text-sm"
              >
                <span className="font-medium">{name}</span>
                {supply && <span className="text-xs text-muted-foreground">{supply.sku}</span>}
                {editable ? (
                  <button
                    type="button"
                    data-export-ignore
                    aria-label={`Quitar ${name} de la lista`}
                    title="Quitar"
                    disabled={pendingId !== undefined}
                    className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    onClick={() =>
                      void save(
                        requestedSupplyIds.filter((id) => id !== supplyId),
                        supplyId,
                      )
                    }
                  >
                    {pendingId === supplyId ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <X className="size-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-2" />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Todavía no se ha marcado ningún artículo.
        </p>
      )}
      {pendingId && !requested.has(pendingId) && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" /> Agregando…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
