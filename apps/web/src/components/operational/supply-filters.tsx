import { useState } from "react";

import type { Supply } from "@/api/generated/models";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type SupplyFilterValue = { categoryId: string; supplierId: string };

const ALL = "all";

/** Filter state for the category and supplier dropdowns. */
export function useSupplyFilters() {
  const [value, setValue] = useState<SupplyFilterValue>({ categoryId: ALL, supplierId: ALL });
  const isActive = value.categoryId !== ALL || value.supplierId !== ALL;
  return { value, setValue, isActive };
}

export function matchesSupplyFilters(supply: Supply | undefined, filters: SupplyFilterValue) {
  if (filters.categoryId !== ALL && supply?.category.id !== filters.categoryId) return false;
  if (
    filters.supplierId !== ALL &&
    !supply?.suppliers.some((supplier) => supplier.id === filters.supplierId)
  ) {
    return false;
  }
  return true;
}

/**
 * Category and supplier dropdowns. Options come from the given supplies, so only categories
 * and suppliers that actually appear in the list are offered.
 */
export function SupplyFilters({
  supplies,
  value,
  onChange,
  className,
}: {
  supplies: Supply[];
  value: SupplyFilterValue;
  onChange: (value: SupplyFilterValue) => void;
  className?: string;
}) {
  const categories = uniqueById(supplies.map((supply) => supply.category));
  const suppliers = uniqueById(supplies.flatMap((supply) => supply.suppliers));

  return (
    <div data-export-ignore className={cn("flex flex-wrap gap-2", className)}>
      <Select
        value={value.categoryId}
        onValueChange={(next) => onChange({ ...value, categoryId: next ?? ALL })}
      >
        <SelectTrigger className="h-9" aria-label="Filtrar por categoría">
          <SelectValue>
            {value.categoryId === ALL
              ? "Todas las categorías"
              : (categories.find((category) => category.id === value.categoryId)?.name ??
                "Categoría")}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todas las categorías</SelectItem>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={value.supplierId}
        onValueChange={(next) => onChange({ ...value, supplierId: next ?? ALL })}
      >
        <SelectTrigger className="h-9" aria-label="Filtrar por proveedor">
          <SelectValue>
            {value.supplierId === ALL
              ? "Todos los proveedores"
              : (suppliers.find((supplier) => supplier.id === value.supplierId)?.name ??
                "Proveedor")}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos los proveedores</SelectItem>
          {suppliers.map((supplier) => (
            <SelectItem key={supplier.id} value={supplier.id}>
              {supplier.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function uniqueById<T extends { id: string; name: string }>(items: T[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}
