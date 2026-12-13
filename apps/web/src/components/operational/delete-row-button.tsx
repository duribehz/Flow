import { useState, type ComponentProps, type MouseEvent } from "react";
import { Loader2, Trash2 } from "lucide-react";

import { useGetAuthMe } from "@/api/generated/authentication/authentication";
import { ApiError } from "@/api/http-client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TableCell, TableHead } from "@/components/ui/table";

/** Only administrators may delete operational records; managers never see the button. */
export function useCanDeleteOperations() {
  const meQuery = useGetAuthMe<ApiError>();
  const role = meQuery.data?.status === 200 ? meQuery.data.data.data.role : undefined;
  return role === "admin" || role === "super_admin";
}

/** The one delete button used across the app: a red trash icon on a ghost background. */
export function DeleteIconButton({
  className,
  isPending = false,
  title = "Borrar",
  ...props
}: Omit<ComponentProps<typeof Button>, "children" | "variant" | "size"> & {
  "aria-label": string;
  isPending?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      title={title}
      className={cn("text-destructive hover:bg-destructive/10 hover:text-destructive", className)}
      {...props}
    >
      {isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}

export function DeleteColumnHead() {
  return (
    <TableHead className="w-10">
      <span className="sr-only">Borrar</span>
    </TableHead>
  );
}

/**
 * Trash button for a table row. Asks for confirmation in a dialog that explains what else
 * gets deleted, and stops the click from reaching clickable rows.
 */
export function DeleteRowCell({
  label,
  title,
  description,
  onDelete,
  disabledReason,
  errorMessage,
}: {
  /** Accessible name, e.g. "Borrar pedido 78461FBF". */
  label: string;
  title: string;
  description: string;
  onDelete: () => Promise<unknown>;
  /** When set, the button is disabled and this explains why. */
  disabledReason?: string;
  /** Specific message for a failed delete; falls back to the generic one. */
  errorMessage?: (cause: unknown) => string | undefined;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  function stop(event: MouseEvent) {
    event.stopPropagation();
  }

  async function confirm() {
    setIsDeleting(true);
    setError("");
    try {
      await onDelete();
      setIsOpen(false);
    } catch (cause) {
      setError(
        errorMessage?.(cause) ??
          (cause instanceof ApiError && cause.status === 403
            ? "Solo los administradores pueden borrar registros."
            : "No pudimos borrar el registro. Inténtalo de nuevo."),
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <TableCell
      className="w-10 text-right"
      onClick={stop}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {/* Disabled buttons ignore the pointer, so the reason lives on a wrapper. */}
      <span className="inline-flex" title={disabledReason}>
        <DeleteIconButton
          aria-label={disabledReason ? `${label}: ${disabledReason}` : label}
          title={disabledReason ? undefined : "Borrar"}
          disabled={Boolean(disabledReason)}
          onClick={() => setIsOpen(true)}
        />
      </span>

      {isOpen && (
        <div className="fixed inset-0 z-[70] flex cursor-default items-center justify-center bg-black/10 supports-backdrop-filter:backdrop-blur-xs p-4 text-left">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-row-title"
            aria-describedby="delete-row-description"
            className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl ring-1 ring-foreground/10"
          >
            <h2 id="delete-row-title" className="text-lg font-semibold">
              {title}
            </h2>
            <p id="delete-row-description" className="mt-2 text-sm leading-6 text-muted-foreground">
              {description} Esta acción no se puede deshacer.
            </p>
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" disabled={isDeleting} onClick={() => setIsOpen(false)}>
                Cancelar
              </Button>
              <Button
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={isDeleting}
                onClick={() => void confirm()}
              >
                {isDeleting && <Loader2 className="animate-spin" />}
                {isDeleting ? "Borrando…" : "Borrar"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </TableCell>
  );
}
