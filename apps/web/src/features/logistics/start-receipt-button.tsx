import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ClipboardCheck, Loader2 } from "lucide-react";

import { usePostReplenishmentsReplenishmentIdReceipts } from "@/api/generated/receipts/receipts";
import { ApiError } from "@/api/http-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/api-error";
import { todayIsoDate } from "@/lib/operational-format";

/**
 * Starts the receipt of a submitted order on the chosen operational date (today by default),
 * opening that day of the branch's inventory when needed, and goes to the new receipt.
 */
export function StartReceiptButton({
  replenishmentId,
  onStarted,
}: {
  replenishmentId: string;
  onStarted?: () => Promise<unknown> | void;
}) {
  const navigate = useNavigate();
  const startReceipt = usePostReplenishmentsReplenishmentIdReceipts<ApiError>(replenishmentId);
  const [businessDate, setBusinessDate] = useState(todayIsoDate);
  const [error, setError] = useState("");

  async function handleStart() {
    if (!businessDate) return;
    setError("");
    try {
      const response = await startReceipt.trigger({ businessDate });
      if (response.status !== 201) return;
      await onStarted?.();
      void navigate({
        to: "/receipts/$receiptId",
        params: { receiptId: response.data.data.id },
      });
    } catch (cause) {
      setError(
        getApiErrorMessage(
          cause,
          {
            INVENTORY_DAY_CLOSED: "Las existencias de ese día ya se cerraron. Elige otra fecha.",
            RECEIPT_ALREADY_EXISTS: "Este pedido ya tiene una recepción. Actualiza la página.",
            REPLENISHMENT_NOT_SUBMITTED: "Este pedido ya no está pendiente de recibir.",
          },
          "No pudimos iniciar la recepción.",
        ),
      );
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Fecha operativa de la recepción"
          value={businessDate}
          onChange={(event) => setBusinessDate(event.currentTarget.value)}
          className="h-9 w-auto"
        />
        <Button
          onClick={() => void handleStart()}
          disabled={!businessDate || startReceipt.isMutating}
        >
          {startReceipt.isMutating ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ClipboardCheck className="size-4" />
          )}
          Iniciar recepción
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
