import { useState, type FormEvent } from "react";
import { X } from "lucide-react";

import {
  patchCategoriesCategoryId,
  usePostCategories,
} from "@/api/generated/categories/categories";
import type { Category } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormChanged } from "@/lib/use-form-changed";

type CreateCategoryDialogProps = {
  /** When given, the dialog renames this category instead of creating one. */
  category?: Category;
  onClose: () => void;
  onCreated: () => Promise<unknown>;
};

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Ingresa un nombre válido para la categoría.",
  CATEGORY_NAME_CONFLICT: "Ya existe una categoría con ese nombre.",
  CATEGORY_NOT_FOUND: "Esta categoría ya no existe.",
};

export function CreateCategoryDialog({ category, onClose, onCreated }: CreateCategoryDialogProps) {
  const formChange = useFormChanged();
  const [submissionError, setSubmissionError] = useState<string>();
  const [isUpdating, setIsUpdating] = useState(false);
  const create = usePostCategories<ApiError>();
  const isMutating = create.isMutating || isUpdating;
  const isEditing = Boolean(category);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmissionError(undefined);

    const formData = new FormData(event.currentTarget);

    const name = String(formData.get("name") ?? "").trim();

    try {
      if (category) {
        setIsUpdating(true);
        await patchCategoriesCategoryId(category.id, { name });
      } else {
        await create.trigger({ name });
      }
      await onCreated();
      onClose();
    } catch (error) {
      setSubmissionError(getErrorMessage(error));
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/10 supports-backdrop-filter:backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-category-title"
        className="w-full max-w-md rounded-xl bg-background shadow-xl ring-1 ring-foreground/10"
      >
        <div className="flex items-start justify-between border-b px-6 py-5">
          <div>
            <h2 id="create-category-title" className="text-xl font-semibold">
              {isEditing ? "Editar categoría" : "Agregar categoría"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isEditing
                ? "El nuevo nombre se verá en todos los artículos de esta categoría."
                : "Crea una categoría para organizar los artículos."}
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form {...formChange.formProps} onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <label htmlFor="category-name" className="mb-2 block text-sm font-medium">
              Nombre
            </label>
            <Input
              id="category-name"
              name="name"
              required
              maxLength={200}
              autoFocus
              defaultValue={category?.name}
              placeholder="Ej. Aceites"
              className="h-11"
            />
          </div>

          {submissionError && (
            <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {submissionError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              className="h-10 px-4"
              disabled={!formChange.changed || isMutating}
            >
              {isMutating ? "Guardando..." : isEditing ? "Guardar cambios" : "Guardar categoría"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError && isApiErrorData(error.data)) {
    return errorMessages[error.data.error.code] ?? error.data.error.message;
  }

  return "No fue posible guardar la categoría. Inténtalo de nuevo.";
}

function isApiErrorData(value: unknown): value is { error: { code: string; message: string } } {
  if (!value || typeof value !== "object" || !("error" in value)) {
    return false;
  }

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
