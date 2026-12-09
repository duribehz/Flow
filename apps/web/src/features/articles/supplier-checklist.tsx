import { useState } from "react";
import { Plus, Search } from "lucide-react";

import type { Supplier } from "@/api/generated/models/supplier";
import { Input } from "@/components/ui/input";

type SupplierChecklistProps = {
  suppliers: Supplier[];
  selectedIds: string[];
  onChange: (supplierIds: string[]) => void;
  /** Offers to create a supplier, prefilled with the current search. */
  onCreate?: (name: string) => void;
};

/**
 * Supplier picker with search. It is excluded from form-change tracking (`data-form-ignore`):
 * callers compare `selectedIds` themselves, since filtering adds and removes checkboxes.
 */
export function SupplierChecklist({
  suppliers,
  selectedIds,
  onChange,
  onCreate,
}: SupplierChecklistProps) {
  const [search, setSearch] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const visibleSuppliers = normalizedSearch
    ? suppliers.filter((supplier) => supplier.name.toLowerCase().includes(normalizedSearch))
    : suppliers;
  const hasExactMatch = suppliers.some(
    (supplier) => supplier.name.trim().toLowerCase() === normalizedSearch,
  );

  function toggleSupplier(supplierId: string) {
    onChange(
      selectedIds.includes(supplierId)
        ? selectedIds.filter((id) => id !== supplierId)
        : [...selectedIds, supplierId],
    );
  }

  return (
    <div data-form-ignore className="rounded-lg border">
      {suppliers.length > 0 && (
        <div className="relative border-b p-2">
          <Search className="pointer-events-none absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Buscar proveedor"
            placeholder="Buscar proveedor"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              // Enter in the search must not submit the article form.
              if (event.key === "Enter") event.preventDefault();
            }}
            className="h-9 pl-8"
          />
        </div>
      )}
      <div className="max-h-44 space-y-1 overflow-y-auto p-2">
        {visibleSuppliers.map((supplier) => (
          <label
            key={supplier.id}
            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted"
          >
            <input
              type="checkbox"
              checked={selectedIds.includes(supplier.id)}
              onChange={() => toggleSupplier(supplier.id)}
              className="size-4 rounded border-input accent-foreground"
            />
            <span className="min-w-0 flex-1 truncate">{supplier.name}</span>
          </label>
        ))}
        {suppliers.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">No hay proveedores registrados.</p>
        )}
        {suppliers.length > 0 && visibleSuppliers.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            Ningún proveedor coincide con “{search.trim()}”.
          </p>
        )}
        {onCreate && normalizedSearch && !hasExactMatch && (
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-muted"
            onClick={() => {
              onCreate(search.trim());
              setSearch("");
            }}
          >
            <Plus className="size-4" />
            Crear proveedor “{search.trim()}”
          </button>
        )}
      </div>
    </div>
  );
}
