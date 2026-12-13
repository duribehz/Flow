import { useState } from "react";
import { Pencil, Plus, RefreshCw, SearchX, Truck } from "lucide-react";

import type { Supplier } from "@/api/generated/models";
import { deleteSuppliersSupplierId, useGetSuppliers } from "@/api/generated/suppliers/suppliers";
import { ApiError } from "@/api/http-client";
import { TableCard, TableSearch, TableToolbar } from "@/components/operational/data-table";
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
import { CreateSupplierDialog } from "./create-supplier-dialog";

export function SuppliersPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier>();
  const { data, error, isLoading, mutate } = useGetSuppliers<ApiError>();
  const [search, setSearch] = useState("");
  const canDelete = useCanDeleteOperations();
  const columnCount = canDelete ? 5 : 4;
  const allSuppliers = data?.data.data ?? [];
  const normalizedSearch = search.trim().toLowerCase();
  const suppliers = normalizedSearch
    ? allSuppliers.filter((supplier) =>
        [supplier.name, supplier.phoneNumber, supplier.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch),
      )
    : allSuppliers;

  return (
    <>
      <PageFrame>
        <PageHeader
          title="Proveedores"
          description="Administra los proveedores que abastecen a tus sucursales."
          actions={
            <Button onClick={() => setIsCreateOpen(true)}>
              <Plus /> Agregar proveedor
            </Button>
          }
        />

        <TableToolbar>
          <TableSearch
            aria-label="Buscar proveedores"
            placeholder="Buscar por nombre, teléfono o correo"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </TableToolbar>

        <TableCard>
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Acciones</span>
                </TableHead>
                {canDelete && <DeleteColumnHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <LoadingRows columnCount={columnCount} />}
              {!isLoading && error && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <RefreshCw />
                        </EmptyMedia>
                        <EmptyTitle>No pudimos cargar los proveedores</EmptyTitle>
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
                suppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell className="font-medium">{supplier.name}</TableCell>
                    <TableCell>{supplier.phoneNumber ?? "No registrado"}</TableCell>
                    <TableCell>{supplier.email ?? "No registrado"}</TableCell>
                    <TableCell className="w-12 text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar proveedor ${supplier.name}`}
                        title="Editar"
                        onClick={() => setEditing(supplier)}
                      >
                        <Pencil />
                      </Button>
                    </TableCell>
                    {canDelete && (
                      <DeleteRowCell
                        label={`Borrar proveedor ${supplier.name}`}
                        title={`¿Borrar el proveedor ${supplier.name}?`}
                        description="El proveedor dejará de aparecer en el listado y se quitará de los artículos que lo tengan asignado."
                        errorMessage={(cause) =>
                          cause instanceof ApiError && cause.status === 409
                            ? "No se puede borrar: el proveedor tiene órdenes de compra o solicitudes de reabastecimiento."
                            : undefined
                        }
                        onDelete={async () => {
                          await deleteSuppliersSupplierId(supplier.id);
                          await mutate();
                        }}
                      />
                    )}
                  </TableRow>
                ))}
              {!isLoading && !error && allSuppliers.length > 0 && suppliers.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <SearchX />
                        </EmptyMedia>
                        <EmptyTitle>Sin resultados</EmptyTitle>
                        <EmptyDescription>
                          Ningún proveedor coincide con “{search.trim()}”.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && !error && allSuppliers.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <Truck />
                        </EmptyMedia>
                        <EmptyTitle>No hay proveedores</EmptyTitle>
                        <EmptyDescription>
                          Los proveedores que registres aparecerán en este listado.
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
        <CreateSupplierDialog
          key={editing?.id ?? "new"}
          supplier={editing}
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

function LoadingRows({ columnCount }: { columnCount: number }) {
  return Array.from({ length: 4 }, (_, index) => (
    <TableRow key={index} className="hover:bg-transparent">
      <TableCell colSpan={columnCount}>
        <div className="h-4 w-full max-w-[720px] animate-pulse rounded bg-muted" />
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
