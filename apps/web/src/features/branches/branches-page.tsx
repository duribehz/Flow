import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Building2, Plus, RefreshCw } from "lucide-react";

import { useGetBranches } from "@/api/generated/branches/branches";
import { ApiError } from "@/api/http-client";
import { TableCard } from "@/components/operational/data-table";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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
import { CreateBranchDialog } from "./create-branch-dialog";

export function BranchesPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const { data, error, isLoading, mutate } = useGetBranches<ApiError>();
  const branches = data?.data.data ?? [];

  return (
    <>
      <PageFrame>
        <PageHeader
          title="Sucursales"
          description="Administra las sucursales donde opera la operación."
          actions={
            <Button onClick={() => setIsCreateOpen(true)}>
              <Plus /> Agregar sucursal
            </Button>
          }
        />

        <TableCard className="max-w-2xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sucursal</TableHead>
                <TableHead className="w-px text-right">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <LoadingRows />}
              {!isLoading && error && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={2} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <RefreshCw />
                        </EmptyMedia>
                        <EmptyTitle>No pudimos cargar las sucursales</EmptyTitle>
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
                branches.length > 0 &&
                branches.map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell className="font-medium">{branch.name}</TableCell>
                    <TableCell className="text-right">
                      <Link
                        to="/branches/$branchId/supply-settings"
                        params={{ branchId: branch.id }}
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                      >
                        Configurar artículos
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && !error && branches.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={2} className="h-[280px] p-6">
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <Building2 />
                        </EmptyMedia>
                        <EmptyTitle>No hay sucursales</EmptyTitle>
                        <EmptyDescription>
                          Las sucursales que registres aparecerán en este listado.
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

      {isCreateOpen && (
        <CreateBranchDialog onClose={() => setIsCreateOpen(false)} onCreated={() => mutate()} />
      )}
    </>
  );
}

function LoadingRows() {
  return Array.from({ length: 4 }, (_, index) => (
    <TableRow key={index} className="hover:bg-transparent">
      <TableCell colSpan={2}>
        <div className="h-4 w-full max-w-[320px] animate-pulse rounded bg-muted" />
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
