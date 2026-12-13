import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";

import type { Category, Supply, Supplier, Unit } from "@/api/generated/models";
import { usePatchSuppliesSupplyId, usePostSupplies } from "@/api/generated/supplies/supplies";
import { ApiError } from "@/api/http-client";
import { DeleteIconButton } from "@/components/operational/delete-row-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  parseMoneyToCents,
  parseStoredQuantity,
  storedQuantityToInput,
} from "@/lib/operational-format";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CreateUnitForm } from "./create-unit-form";
import { CreateSupplierDialog } from "@/features/suppliers/create-supplier-dialog";
import { SupplierChecklist } from "./supplier-checklist";
import { useFormChanged } from "@/lib/use-form-changed";

type CreateSupplyDialogProps = {
  supply?: Supply;
  categories: Category[];
  units: Unit[];
  suppliers: Supplier[];
  onClose: () => void;
  onCreated: () => Promise<unknown>;
  onUnitCreated: () => Promise<unknown>;
  onSupplierCreated: () => Promise<unknown>;
};

/** An extra unit row being edited: how much one `unitId` equals in the base unit. */
type ExtraUnitDraft = { key: number; unitId: string; equivalence: string };

let nextDraftKey = 0;
function toDrafts(supply: Supply | undefined): ExtraUnitDraft[] {
  return (supply?.extraUnits ?? []).map((unit) => ({
    key: nextDraftKey++,
    unitId: unit.id,
    equivalence: storedQuantityToInput(unit.baseQuantity),
  }));
}

function draftsSignature(drafts: { unitId: string; equivalence: string }[]) {
  return JSON.stringify(
    drafts.map((draft) => [draft.unitId, parseStoredQuantity(draft.equivalence)]),
  );
}

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Revisa los datos ingresados e inténtalo de nuevo.",
  CATEGORY_NOT_FOUND: "La categoría seleccionada ya no está disponible.",
  UNIT_NOT_FOUND: "La unidad seleccionada ya no está disponible.",
  SUPPLIER_NOT_FOUND: "Uno de los proveedores seleccionados ya no está disponible.",
  SUPPLIER_REQUIRED: "Selecciona al menos un proveedor.",
  DUPLICATE_SUPPLIER_IDS: "No puedes seleccionar el mismo proveedor más de una vez.",
  SUPPLY_SKU_CONFLICT: "Ya existe un artículo con ese código.",
};

export function CreateSupplyDialog({
  supply,
  categories,
  units,
  suppliers,
  onClose,
  onCreated,
  onUnitCreated,
  onSupplierCreated,
}: CreateSupplyDialogProps) {
  const formChange = useFormChanged();
  const isEditing = Boolean(supply);
  const [categoryId, setCategoryId] = useState(supply?.category.id ?? categories[0]?.id ?? "");
  const [unitId, setUnitId] = useState(supply?.unit.id ?? units[0]?.id ?? "");
  const [supplierIds, setSupplierIds] = useState<string[]>(
    supply?.suppliers.map((item) => item.id) ?? [],
  );
  const [isActive, setIsActive] = useState(supply?.active ?? true);
  const [extraUnits, setExtraUnits] = useState<ExtraUnitDraft[]>(() => toDrafts(supply));
  const [isCreatingUnit, setIsCreatingUnit] = useState(false);
  // Name to prefill when creating a supplier from here; undefined while the dialog is closed.
  const [newSupplierName, setNewSupplierName] = useState<string>();
  const [submissionError, setSubmissionError] = useState<string>();
  const createMutation = usePostSupplies<ApiError>();
  const updateMutation = usePatchSuppliesSupplyId<ApiError>(supply?.id ?? "");
  const isMutating = createMutation.isMutating || updateMutation.isMutating;
  const hasReferenceData = categories.length > 0 && units.length > 0 && suppliers.length > 0;
  // The category and unit pickers are not native form fields, so the form-change tracker
  // cannot see them; compare them to the article directly.
  const selectsChanged = supply
    ? categoryId !== supply.category.id ||
      unitId !== supply.unit.id ||
      [...supplierIds].sort().join() !==
        supply.suppliers
          .map((item) => item.id)
          .sort()
          .join() ||
      draftsSignature(extraUnits) !== draftsSignature(toDrafts(supply))
    : false;
  const baseUnit = units.find((unit) => unit.id === unitId);
  const usedUnitIds = new Set([unitId, ...extraUnits.map((draft) => draft.unitId)]);
  const freeUnits = units.filter((unit) => !usedUnitIds.has(unit.id));

  function updateDraft(key: number, change: Partial<ExtraUnitDraft>) {
    setExtraUnits((drafts) =>
      drafts.map((draft) => (draft.key === key ? { ...draft, ...change } : draft)),
    );
  }

  function addDraft() {
    const unit = freeUnits[0];
    if (!unit) return;
    setExtraUnits((drafts) => [
      ...drafts,
      { key: nextDraftKey++, unitId: unit.id, equivalence: "" },
    ]);
  }
  const hasChanges = formChange.changed || selectsChanged;

  useEffect(() => {
    if (!categoryId && categories[0]) setCategoryId(categories[0].id);
  }, [categories, categoryId]);

  useEffect(() => {
    if (!unitId && units[0]) setUnitId(units[0].id);
  }, [units, unitId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmissionError(undefined);

    if (supplierIds.length === 0) {
      setSubmissionError("Selecciona al menos un proveedor marcando la casilla correspondiente.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const description = String(formData.get("description") ?? "").trim();
    const unitCost = parseMoneyToCents(String(formData.get("unitCost") ?? ""));
    if (unitCost === null) {
      setSubmissionError("Ingresa un costo válido con máximo dos decimales.");
      return;
    }

    const parsedExtraUnits = [];
    for (const draft of extraUnits) {
      if (draft.unitId === unitId) continue;
      const unit = units.find((item) => item.id === draft.unitId);
      const baseQuantity = parseStoredQuantity(draft.equivalence);
      if (!baseQuantity) {
        setSubmissionError(
          `Indica a cuánto ${baseUnit?.symbol ?? ""} equivale 1 ${unit?.symbol ?? "unidad"} (máximo tres decimales).`,
        );
        return;
      }
      parsedExtraUnits.push({ unitId: draft.unitId, baseQuantity });
    }

    const payload = {
      name: String(formData.get("name") ?? "").trim(),
      description: description || null,
      categoryId,
      unitId,
      supplierIds,
      extraUnits: parsedExtraUnits,
      unitCost,
      active: isActive,
    };

    try {
      if (supply) {
        await updateMutation.trigger(payload);
      } else {
        await createMutation.trigger(payload);
      }
      await onCreated();
      onClose();
    } catch (error) {
      setSubmissionError(getErrorMessage(error));
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/10 supports-backdrop-filter:backdrop-blur-xs p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-supply-title"
          className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-xl bg-background shadow-xl ring-1 ring-foreground/10"
        >
          <div className="flex items-start justify-between border-b px-6 py-5">
            <div>
              <h2 id="create-supply-title" className="text-xl font-semibold">
                {isEditing ? "Editar artículo" : "Agregar artículo"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isEditing
                  ? "Modifica los datos del artículo y sus proveedores."
                  : "Registra un nuevo artículo y sus proveedores."}
              </p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={onClose}>
              <X />
            </Button>
          </div>

          <form {...formChange.formProps} onSubmit={handleSubmit} className="space-y-5 p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Nombre" htmlFor="supply-name">
                <Input
                  id="supply-name"
                  name="name"
                  defaultValue={supply?.name ?? ""}
                  required
                  maxLength={200}
                  autoFocus
                  placeholder="Nombre del artículo"
                  className="h-11"
                />
              </Field>
            </div>

            <Field label="Descripción" htmlFor="supply-description">
              <textarea
                id="supply-description"
                name="description"
                defaultValue={supply?.description ?? ""}
                rows={3}
                placeholder="Descripción opcional"
                className="w-full resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Categoría" htmlFor="supply-category">
                <Select value={categoryId} onValueChange={(value) => setCategoryId(value ?? "")}>
                  <SelectTrigger id="supply-category" className="h-11 w-full px-3">
                    <SelectValue placeholder="Selecciona una categoría">
                      {categories.find((category) => category.id === categoryId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field
                label="Unidad"
                htmlFor="supply-unit"
                action={
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
                    onClick={() => setIsCreatingUnit(true)}
                  >
                    <Plus className="size-3.5" />
                    Nueva unidad
                  </button>
                }
              >
                <Select value={unitId} onValueChange={(value) => setUnitId(value ?? "")}>
                  <SelectTrigger id="supply-unit" className="h-11 w-full px-3">
                    <SelectValue placeholder="Selecciona una unidad">
                      {units.find((unit) => unit.id === unitId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((unit) => (
                      <SelectItem key={unit.id} value={unit.id}>
                        {unit.name} ({unit.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Otras unidades</span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline disabled:opacity-50 disabled:no-underline"
                  disabled={freeUnits.length === 0}
                  onClick={addDraft}
                >
                  <Plus className="size-3.5" />
                  Agregar unidad
                </button>
              </div>
              {extraUnits.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Solo se usa{" "}
                  {baseUnit ? `${baseUnit.name} (${baseUnit.symbol})` : "la unidad base"}. Agrega
                  otras unidades (p. ej. gramos o cajas) indicando su equivalencia.
                </p>
              ) : (
                <ul className="space-y-2">
                  {extraUnits.map((draft) => {
                    const choices = units.filter(
                      (unit) => unit.id === draft.unitId || !usedUnitIds.has(unit.id),
                    );
                    const current = units.find((unit) => unit.id === draft.unitId);
                    return (
                      <li key={draft.key} className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">1</span>
                        <Select
                          value={draft.unitId}
                          onValueChange={(value) =>
                            value && updateDraft(draft.key, { unitId: value })
                          }
                        >
                          <SelectTrigger aria-label="Unidad adicional" className="h-10 w-36 px-3">
                            <SelectValue>
                              {current ? `${current.name} (${current.symbol})` : ""}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {choices.map((unit) => (
                              <SelectItem key={unit.id} value={unit.id}>
                                {unit.name} ({unit.symbol})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <span className="text-sm text-muted-foreground">=</span>
                        <Input
                          aria-label={`Equivalencia de ${current?.symbol ?? "la unidad"} en ${baseUnit?.symbol ?? "la unidad base"}`}
                          inputMode="decimal"
                          value={draft.equivalence}
                          onChange={(event) =>
                            updateDraft(draft.key, { equivalence: event.currentTarget.value })
                          }
                          placeholder="0"
                          className="h-10 w-24"
                        />
                        <span className="min-w-8 text-sm text-muted-foreground">
                          {baseUnit?.symbol}
                        </span>
                        <DeleteIconButton
                          aria-label="Quitar unidad"
                          title="Quitar unidad"
                          className="ml-auto"
                          onClick={() =>
                            setExtraUnits((drafts) =>
                              drafts.filter((item) => item.key !== draft.key),
                            )
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-sm font-medium">
                  Proveedores{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({supplierIds.length} seleccionados)
                  </span>
                </span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
                  onClick={() => setNewSupplierName("")}
                >
                  <Plus className="size-3.5" />
                  Nuevo proveedor
                </button>
              </div>
              <SupplierChecklist
                suppliers={suppliers}
                selectedIds={supplierIds}
                onChange={setSupplierIds}
                onCreate={setNewSupplierName}
              />
            </div>

            <Field label="Costo unitario (MXN)" htmlFor="supply-unit-cost">
              <Input
                id="supply-unit-cost"
                name="unitCost"
                type="text"
                inputMode="decimal"
                defaultValue={supply ? (supply.unitCost / 100).toFixed(2) : "0.00"}
                required
                className="h-11"
              />
            </Field>

            <label className="flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.currentTarget.checked)}
                className="size-4 rounded border-input accent-foreground"
              />
              Artículo activo
            </label>

            {!hasReferenceData && (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                Se necesita al menos una categoría, una unidad activa y un proveedor para registrar
                artículos.
              </p>
            )}
            {submissionError && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {submissionError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!hasChanges || !hasReferenceData || isMutating}>
                {isMutating ? "Guardando..." : isEditing ? "Guardar cambios" : "Guardar artículo"}
              </Button>
            </div>
          </form>
        </div>
      </div>

      {newSupplierName !== undefined && (
        <CreateSupplierDialog
          initialName={newSupplierName}
          onClose={() => setNewSupplierName(undefined)}
          onCreated={async (created) => {
            await onSupplierCreated();
            if (created) {
              setSupplierIds((current) =>
                current.includes(created.id) ? current : [...current, created.id],
              );
            }
          }}
        />
      )}

      {isCreatingUnit && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/10 supports-backdrop-filter:backdrop-blur-xs p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-unit-title"
            className="w-full max-w-md rounded-xl bg-background shadow-xl ring-1 ring-foreground/10"
          >
            <div className="border-b px-6 py-5">
              <h2 id="create-unit-title" className="text-xl font-semibold">
                Agregar unidad
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Define una unidad para medir los artículos.
              </p>
            </div>
            <div className="p-6">
              <CreateUnitForm
                onCancel={() => setIsCreatingUnit(false)}
                onCreated={async (unit) => {
                  await onUnitCreated();
                  setUnitId(unit.id);
                  setIsCreatingUnit(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Field({
  label,
  htmlFor,
  action,
  children,
}: {
  label: string;
  htmlFor: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
        </label>
        {action}
      </div>
      {children}
    </div>
  );
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError && isApiErrorData(error.data)) {
    return errorMessages[error.data.error.code] ?? error.data.error.message;
  }

  return "No fue posible guardar el artículo. Inténtalo de nuevo.";
}

function isApiErrorData(value: unknown): value is { error: { code: string; message: string } } {
  if (!value || typeof value !== "object" || !("error" in value)) return false;
  const error = value.error;
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string" &&
    "message" in error &&
    typeof error.message === "string",
  );
}
