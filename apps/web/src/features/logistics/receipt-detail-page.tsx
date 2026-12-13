import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Loader2, Save, X } from "lucide-react";

import { useGetIncidents, usePostIncidents } from "@/api/generated/incidents/incidents";
import type {
  IncidentType,
  ReceiptItem,
  Supply,
  UpdateReceiptItemCondition,
} from "@/api/generated/models";
import {
  useGetReceiptsReceiptId,
  usePatchReceiptsReceiptId,
  usePatchReceiptsReceiptIdItemsItemId,
  usePostReceiptsReceiptIdComplete,
} from "@/api/generated/receipts/receipts";
import { useGetSupplies } from "@/api/generated/supplies/supplies";
import { UnitSelect } from "@/components/operational/unit-select";
import { entryQuantityToInput, formatEntryQuantity, supplyUnitOptions } from "@/lib/supply-units";
import { ApiError } from "@/api/http-client";
import { ExportActions } from "@/components/operational/export-actions";
import { PrintSheet } from "@/components/operational/print-sheet";
import { BackButton } from "@/components/operational/back-button";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { StatusBadge } from "@/components/operational/status-badge";
import {
  matchesSupplyFilters,
  SupplyFilters,
  useSupplyFilters,
} from "@/components/operational/supply-filters";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDate, formatStoredQuantity, parseStoredQuantity } from "@/lib/operational-format";
import {
  conditionLabels,
  EmptyState,
  ErrorState,
  fieldClassName,
  getErrorMessage,
  incidentTypeLabels,
  InlineMessage,
  LoadingState,
  StatusMessage,
} from "./logistics-ui";

export function ReceiptDetailPage() {
  const { receiptId } = useParams({ from: "/receipts/$receiptId" });
  const navigate = useNavigate();
  const receiptQuery = useGetReceiptsReceiptId<ApiError>(receiptId);
  const incidentsQuery = useGetIncidents<ApiError>({ receiptId });
  const updateNotes = usePatchReceiptsReceiptId<ApiError>(receiptId);
  const complete = usePostReceiptsReceiptIdComplete<ApiError>(receiptId);
  const receipt = receiptQuery.data?.status === 200 ? receiptQuery.data.data.data : undefined;
  const incidents = incidentsQuery.data?.status === 200 ? incidentsQuery.data.data.data : [];
  const [notes, setNotes] = useState("");
  const [notesFeedback, setNotesFeedback] = useState<{ tone: "success" | "error"; text: string }>();
  const [completeError, setCompleteError] = useState<string>();
  const [incidentDraft, setIncidentDraft] = useState<IncidentDraft>();
  const suppliesQuery = useGetSupplies<ApiError>();
  const supplies = suppliesQuery.data?.status === 200 ? suppliesQuery.data.data.data : [];
  const supplyById = new Map(supplies.map((supply) => [supply.id, supply]));
  const filters = useSupplyFilters();
  const receiptSupplies = (receipt?.items ?? []).flatMap((item) => {
    const supply = supplyById.get(item.supply.id);
    return supply ? [supply] : [];
  });
  const visibleItems = (receipt?.items ?? []).filter((item) =>
    matchesSupplyFilters(supplyById.get(item.supply.id), filters.value),
  );

  useEffect(() => setNotes(receipt?.notes ?? ""), [receipt?.notes]);

  async function handleSaveNotes(event: React.FormEvent) {
    event.preventDefault();
    setNotesFeedback(undefined);
    try {
      await updateNotes.trigger({ notes: notes.trim() || null });
      await receiptQuery.mutate();
      setNotesFeedback({ tone: "success", text: "Notas guardadas." });
    } catch (error) {
      setNotesFeedback({ tone: "error", text: getErrorMessage(error) });
    }
  }

  async function handleComplete() {
    if (!receipt?.items.every((item) => item.checkedAt)) {
      setCompleteError("Guarda la revisión de todas las líneas antes de completar la recepción.");
      return;
    }
    setCompleteError(undefined);
    try {
      await complete.trigger();
      await receiptQuery.mutate();
    } catch (error) {
      setCompleteError(getErrorMessage(error));
    }
  }

  const isLoading = receiptQuery.isLoading || incidentsQuery.isLoading;
  const error = receiptQuery.error ?? incidentsQuery.error;
  const editable = receipt?.status === "in_progress" || receipt?.status === "pending";

  return (
    <PageFrame>
      <BackButton onClick={() => void navigate({ to: "/receipts" })} />
      {isLoading && <LoadingState label="Cargando recepción…" />}
      {!isLoading && error && (
        <ErrorState
          error={error}
          title="No pudimos cargar la recepción"
          onRetry={() => void Promise.all([receiptQuery.mutate(), incidentsQuery.mutate()])}
        />
      )}
      {!isLoading && !error && receipt && (
        <>
          <PageHeader
            title={receipt.receiptNumber}
            description={`${receipt.branch.name} · Fecha operativa ${formatDate(receipt.businessDate)} · ${receipt.items.length} líneas por revisar`}
            actions={
              <>
                <ExportActions fileName={`recepcion ${receipt.receiptNumber}`} />
                <StatusBadge status={receipt.status} />
              </>
            }
          />

          <Card>
            <CardHeader>
              <CardTitle>Notas de recepción</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={handleSaveNotes}>
                <label className="block text-sm font-medium" htmlFor="receipt-notes">
                  Observaciones generales
                </label>
                <textarea
                  id="receipt-notes"
                  className={`${fieldClassName} min-h-24 resize-y`}
                  maxLength={2000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  disabled={!editable}
                  placeholder="Información relevante para la recepción"
                />
                <div className="flex flex-wrap items-center gap-3">
                  {editable && (
                    <Button
                      type="submit"
                      variant="default"
                      disabled={
                        updateNotes.isMutating || notes.trim() === (receipt.notes ?? "").trim()
                      }
                    >
                      {updateNotes.isMutating ? <Loader2 className="animate-spin" /> : <Save />}{" "}
                      {updateNotes.isMutating ? "Guardando…" : "Guardar notas"}
                    </Button>
                  )}
                </div>
                {notesFeedback && (
                  <StatusMessage tone={notesFeedback.tone}>{notesFeedback.text}</StatusMessage>
                )}
              </form>
            </CardContent>
          </Card>

          <section aria-labelledby="receipt-lines" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="receipt-lines" className="text-lg font-semibold">
                  Revisión de artículos
                </h2>
                <p className="text-sm text-muted-foreground">
                  Las cantidades admiten hasta tres decimales.
                </p>
              </div>
              <SupplyFilters
                supplies={receiptSupplies}
                value={filters.value}
                onChange={filters.setValue}
              />
            </div>
            {visibleItems.length === 0 && receipt.items.length > 0 && (
              <EmptyState
                title="Sin coincidencias"
                description="Ningún artículo de esta recepción coincide con los filtros."
              />
            )}
            {visibleItems.map((item) => (
              <ReceiptItemEditor
                key={item.id}
                receiptId={receiptId}
                item={item}
                supply={supplyById.get(item.supply.id)}
                editable={editable}
                onSaved={() => receiptQuery.mutate()}
                onReport={setIncidentDraft}
              />
            ))}
          </section>

          <section aria-labelledby="incidents-title" className="space-y-4">
            <h2 id="incidents-title" className="text-lg font-semibold">
              Incidencias de esta recepción
            </h2>
            {incidents.length === 0 ? (
              <EmptyState
                title="Sin incidencias"
                description="No se han reportado problemas durante esta recepción."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {incidents.map((incident) => (
                  <button
                    key={incident.id}
                    type="button"
                    className="rounded-xl border bg-card p-5 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    onClick={() =>
                      void navigate({
                        to: "/incidents/$incidentId",
                        params: { incidentId: incident.id },
                      })
                    }
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-semibold">{incident.incidentNumber}</span>
                      <StatusBadge status={incident.status} />
                    </span>
                    <span className="mt-2 block text-sm font-medium">
                      {incidentTypeLabels[incident.type]}
                    </span>
                    <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                      {incident.description}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {editable && (
            <Card className="border-emerald-200 bg-emerald-50/40">
              <CardContent className="space-y-4">
                <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-semibold">Finalizar recepción</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Al completar, las cantidades recibidas en buen estado se incorporarán al
                      inventario.
                    </p>
                  </div>
                  <Button onClick={() => void handleComplete()} disabled={complete.isMutating}>
                    {complete.isMutating ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}{" "}
                    {complete.isMutating ? "Completando…" : "Completar recepción"}
                  </Button>
                </div>
                {completeError && <InlineMessage>{completeError}</InlineMessage>}
              </CardContent>
            </Card>
          )}
          {incidentDraft && (
            <IncidentDialog
              receiptId={receiptId}
              draft={incidentDraft}
              onClose={() => setIncidentDraft(undefined)}
              onCreated={() => incidentsQuery.mutate()}
            />
          )}

          <PrintSheet
            title={`Recepción ${receipt.receiptNumber} · ${receipt.branch.name}`}
            subtitle={formatDate(receipt.businessDate)}
            columns={[{ header: "Artículo" }, { header: "Recibido", align: "right" }]}
            rows={[...receipt.items]
              .sort((a, b) => a.supply.name.localeCompare(b.supply.name, "es"))
              .map((item) => ({
                key: item.id,
                cells: [
                  item.supply.name,
                  item.receivedQuantity == null
                    ? "—"
                    : formatEntryQuantity(
                        item.receivedQuantity,
                        item,
                        supplyUnitOptions(supplyById.get(item.supply.id)),
                      ),
                ],
              }))}
          />
        </>
      )}
    </PageFrame>
  );
}

function ReceiptItemEditor({
  receiptId,
  item,
  supply,
  editable,
  onSaved,
  onReport,
}: {
  receiptId: string;
  item: ReceiptItem;
  /** The article, for its units; lines fall back to plain numbers until it loads. */
  supply?: Supply;
  editable: boolean;
  onSaved: () => Promise<unknown>;
  onReport: (draft: IncidentDraft) => void;
}) {
  const updateItem = usePatchReceiptsReceiptIdItemsItemId<ApiError>(receiptId, item.id);
  const savedReceived = entryQuantityToInput(item.receivedQuantity, item);
  const savedUnitId = item.entryUnitId ?? "";
  const [received, setReceived] = useState(savedReceived);
  // Unit the quantity is typed in; "" means the article's base unit. Defaults to the unit
  // the order was placed in.
  const [unitId, setUnitId] = useState(savedUnitId);
  const [condition, setCondition] = useState<UpdateReceiptItemCondition>(item.condition);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string }>();
  const unitOptions = supplyUnitOptions(supply);
  const baseUnitId = supply?.unit.id ?? "";

  useEffect(() => {
    setReceived(entryQuantityToInput(item.receivedQuantity, item));
    setUnitId(item.entryUnitId ?? "");
    setCondition(item.condition);
  }, [item]);

  async function saveLine() {
    const receivedQuantity = parseStoredQuantity(received);
    if (receivedQuantity == null) {
      setFeedback({ tone: "error", text: "Usa una cantidad válida con máximo tres decimales." });
      return false;
    }
    setFeedback(undefined);
    try {
      await updateItem.trigger({ receivedQuantity, unitId: unitId || null, condition });
      await onSaved();
      setFeedback({ tone: "success", text: "Línea guardada." });
      return true;
    } catch (error) {
      setFeedback({ tone: "error", text: getErrorMessage(error) });
      return false;
    }
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    await saveLine();
  }

  async function handleReport() {
    if (!(await saveLine())) return;
    onReport({
      itemId: item.id,
      itemName: item.supply.name,
      condition: condition as IncidentType,
    });
  }

  const hasIncident = condition !== "good";
  // A line that was never reviewed must be saved once even if the defaults are right.
  const isDirty =
    received !== savedReceived || unitId !== savedUnitId || condition !== item.condition;
  const expected = item.expectedQuantity;
  const expectedText = supply
    ? formatEntryQuantity(
        expected,
        {
          entryUnitId: item.requestedEntryUnitId,
          entryUnitBaseQuantity: item.requestedEntryUnitBaseQuantity,
        },
        unitOptions,
      )
    : formatStoredQuantity(expected);
  const canSave = isDirty || !item.checkedAt;

  return (
    <Card className={item.checkedAt ? "border-emerald-200" : undefined}>
      <CardHeader className="border-b">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <CardTitle>{item.supply.name}</CardTitle>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {item.supply.sku} · {item.usagePurposeName}
            </p>
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">Esperado: </span>
            <strong>{expectedText}</strong>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSave}>
          <div>
            <QuantityInput
              id={`received-${item.id}`}
              label="Recibido"
              value={received}
              onChange={setReceived}
              disabled={!editable}
              unit={
                <UnitSelect
                  aria-label={`Unidad recibida de ${item.supply.name}`}
                  options={unitOptions}
                  value={unitId || baseUnitId}
                  disabled={!editable}
                  onChange={(next) => setUnitId(next === baseUnitId ? "" : next)}
                />
              }
            />
            {item.checkedAt && !isDirty && item.entryUnitId && (
              <p className="mt-1 text-xs text-muted-foreground">
                {formatEntryQuantity(item.receivedQuantity, item, unitOptions)}
              </p>
            )}
          </div>
          <div>
            <label className="text-sm font-medium" htmlFor={`condition-${item.id}`}>
              Condición
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <select
                id={`condition-${item.id}`}
                className={`${fieldClassName} h-9 flex-1`}
                value={condition}
                disabled={!editable}
                onChange={(event) => setCondition(event.target.value as UpdateReceiptItemCondition)}
              >
                {Object.entries(conditionLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {editable && (
                <Button
                  type="button"
                  variant="default"
                  disabled={!hasIncident || updateItem.isMutating}
                  onClick={() => void handleReport()}
                >
                  <AlertTriangle /> Crear incidencia
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:col-span-2">
            {editable && (
              <div>
                <Button
                  type="submit"
                  variant="default"
                  disabled={!canSave || updateItem.isMutating}
                >
                  {updateItem.isMutating ? <Loader2 className="animate-spin" /> : <Save />}{" "}
                  {updateItem.isMutating
                    ? "Guardando…"
                    : item.checkedAt && !isDirty
                      ? "Línea guardada"
                      : "Guardar línea"}
                </Button>
              </div>
            )}
            {feedback && <StatusMessage tone={feedback.tone}>{feedback.text}</StatusMessage>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

type IncidentDraft = {
  itemId: string;
  itemName: string;
  condition: IncidentType;
};

function IncidentDialog({
  receiptId,
  draft,
  onClose,
  onCreated,
}: {
  receiptId: string;
  draft: IncidentDraft;
  onClose: () => void;
  onCreated: () => Promise<unknown>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const createIncident = usePostIncidents<ApiError>();
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!description.trim()) return;
    setError(undefined);
    try {
      await createIncident.trigger({
        receiptId,
        receiptItemId: draft.itemId,
        type: draft.condition,
        description: description.trim(),
      });
      await onCreated();
      onClose();
    } catch (submissionError) {
      setError(getErrorMessage(submissionError));
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="incident-dialog-title"
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg rounded-xl bg-background p-0 text-foreground shadow-xl ring-1 ring-foreground/10 backdrop:bg-black/10 backdrop:backdrop-blur-xs"
      onCancel={(event) => {
        event.preventDefault();
        if (!createIncident.isMutating) onClose();
      }}
    >
      <div className="flex items-start justify-between border-b px-6 py-5">
        <div>
          <h2 id="incident-dialog-title" className="flex items-center gap-2 text-xl font-semibold">
            <AlertTriangle className="size-5" /> Crear incidencia
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {draft.itemName} · {incidentTypeLabels[draft.condition]}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          disabled={createIncident.isMutating}
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <form className="space-y-5 p-6" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium" htmlFor="incident-description">
          Descripción
        </label>
        <textarea
          id="incident-description"
          required
          maxLength={4000}
          className={`${fieldClassName} min-h-28 resize-y`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Describe lo ocurrido con esta partida"
        />
        {error && <InlineMessage>{error}</InlineMessage>}
        <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={createIncident.isMutating}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={createIncident.isMutating || !description.trim()}>
            {createIncident.isMutating && <Loader2 className="animate-spin" />}
            {createIncident.isMutating ? "Creando…" : "Confirmar incidencia"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function QuantityInput({
  id,
  label,
  value,
  onChange,
  disabled,
  unit,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  /** Unit picker or symbol shown next to the field. */
  unit?: React.ReactNode;
}) {
  return (
    <div className="text-sm font-medium">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="mt-2 flex items-center gap-2">
        <Input
          id={`${id}-input`}
          type="text"
          inputMode="decimal"
          required
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="0.000"
        />
        {unit}
      </div>
    </div>
  );
}
