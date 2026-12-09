import { useState } from "react";
import { Pencil, Plus, RefreshCw, Tag } from "lucide-react";

import {
  deleteCategoriesCategoryId,
  useGetCategories,
} from "@/api/generated/categories/categories";
import type { Category } from "@/api/generated/models";
import { useGetSupplies } from "@/api/generated/supplies/supplies";
import { ApiError } from "@/api/http-client";
import { TableCard } from "@/components/operational/data-table";
import {
  DeleteColumnHead,
  DeleteRowCell,
  useCanDeleteOperations,
} from "@/components/operational/delete-row-button";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CreateCategoryDialog } from "./create-category-dialog";

export function CategoriesPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Category>();
  const { data, error, isLoading, mutate } = useGetCategories<ApiError>();
  const { data: suppliesData } = useGetSupplies<ApiError>();
  const categories = data?.data.data ?? [];
  const supplies = suppliesData?.data.data ?? [];
  const canDelete = useCanDeleteOperations();
  const columnCount = canDelete ? 4 : 3;

  return (
    <>
      <PageFrame>
        <PageHeader
          title="Categorías"
          description="Organiza los artículos del catálogo en categorías."
          actions={
            <Button onClick={() => setIsCreateOpen(true)}>
              <Plus /> Agregar categoría
            </Button>
          }
        />

        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Categoría</TableHead>
                <TableHead className="w-32 text-right">Artículos</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Acciones</span>
                </TableHead>
                {canDelete && <DeleteColumnHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <LoadingRows />}
              {!isLoading && error && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <RefreshCw />
                        </EmptyMedia>
                        <EmptyTitle>No pudimos cargar las categorías</EmptyTitle>
                        <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
                      </EmptyHeader>
                      <Button variant="outline" onClick={() => void mutate()}>
                        Intentar de nuevo
                      </Button>
                    </Empty>
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                !error &&
                categories.length > 0 &&
                categories.map((category) => {
                  const supplyCount = supplies.filter(
                    (supply) => supply.category.id === category.id,
                  ).length;
                  return (
                    <TableRow key={category.id}>
                      <TableCell className="font-medium">{category.name}</TableCell>
                      <TableCell className="text-right">{supplyCount}</TableCell>
                      <TableCell className="w-12 text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Editar categoría ${category.name}`}
                          title="Editar"
                          onClick={() => setEditing(category)}
                        >
                          <Pencil />
                        </Button>
                      </TableCell>
                      {canDelete && (
                        <DeleteRowCell
                          label={`Borrar categoría ${category.name}`}
                          title={`¿Borrar la categoría ${category.name}?`}
                          description="La categoría dejará de aparecer en el catálogo y en los filtros."
                          disabledReason={
                            supplyCount > 0
                              ? `No se puede borrar: tiene ${supplyCount} ${supplyCount === 1 ? "artículo" : "artículos"}. Cámbialos de categoría primero.`
                              : undefined
                          }
                          errorMessage={(cause) =>
                            cause instanceof ApiError && cause.status === 409
                              ? "La categoría tiene artículos. Cámbialos de categoría antes de borrarla."
                              : undefined
                          }
                          onDelete={async () => {
                            await deleteCategoriesCategoryId(category.id);
                            await mutate();
                          }}
                        />
                      )}
                    </TableRow>
                  );
                })}
              {!isLoading && !error && categories.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <Tag />
                        </EmptyMedia>
                        <EmptyTitle>No hay categorías</EmptyTitle>
                        <EmptyDescription>
                          Las categorías que registres aparecerán en este listado.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableCard>
      </PageFrame>

      {(isCreateOpen || editing) && (
        <CreateCategoryDialog
          key={editing?.id ?? "new"}
          category={editing}
          onClose={() => {
            setIsCreateOpen(false);
            setEditing(undefined);
          }}
          onCreated={() => mutate()}
        />
      )}
    </>
  );
}

function LoadingRows() {
  return Array.from({ length: 4 }, (_, index) => (
    <TableRow key={index} className="hover:bg-transparent">
      <TableCell colSpan={4}>
        <div className="h-4 w-full max-w-[560px] animate-pulse rounded bg-muted" />
      </TableCell>
    </TableRow>
  ));
}

function getErrorMessage(error: ApiError) {
  if (error.status >= 500) {
    return "El servidor no está disponible. Inténtalo de nuevo en unos momentos.";
  }

  return "Verifica tu conexión e inténtalo de nuevo.";
}
