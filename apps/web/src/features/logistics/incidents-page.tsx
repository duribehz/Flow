import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";

import { deleteIncidentsIncidentId, useGetIncidents } from "@/api/generated/incidents/incidents";
import { ApiError } from "@/api/http-client";
import {
  DeleteColumnHead,
  DeleteRowCell,
  useCanDeleteOperations,
} from "@/components/operational/delete-row-button";
import { RowChevron, RowChevronHead, TableCard } from "@/components/operational/data-table";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { StatusBadge } from "@/components/operational/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/operational-format";
import { EmptyState, ErrorState, incidentTypeLabels, LoadingState } from "./logistics-ui";

export function IncidentsPage() {
  const navigate = useNavigate();
  const query = useGetIncidents<ApiError>();
  const canDelete = useCanDeleteOperations();
  const incidents = query.data?.status === 200 ? query.data.data.data : [];

  return (
    <PageFrame>
      <PageHeader
        title="Incidencias"
        description="Consulta y resuelve diferencias detectadas durante la recepción."
      />
      {query.isLoading && <LoadingState label="Cargando incidencias…" />}
      {!query.isLoading && query.error && (
        <ErrorState error={query.error} onRetry={() => void query.mutate()} />
      )}
      {!query.isLoading && !query.error && incidents.length === 0 && (
        <EmptyState
          title="No hay incidencias"
          description="Los problemas reportados desde una recepción aparecerán aquí."
        />
      )}
      {!query.isLoading && !query.error && incidents.length > 0 && (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Número</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="hidden md:table-cell">Descripción</TableHead>
                <TableHead className="hidden sm:table-cell">Reportada</TableHead>
                <TableHead>Estado</TableHead>
                {canDelete && <DeleteColumnHead />}
                <RowChevronHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {incidents.map((incident) => (
                <TableRow
                  key={incident.id}
                  className="cursor-pointer"
                  onClick={() =>
                    void navigate({
                      to: "/incidents/$incidentId",
                      params: { incidentId: incident.id },
                    })
                  }
                >
                  <TableCell className="font-medium">{incident.incidentNumber}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="size-4 text-amber-700" />
                      {incidentTypeLabels[incident.type]}
                    </span>
                  </TableCell>
                  <TableCell className="hidden max-w-xs md:table-cell">
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {incident.description}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                    {formatDateTime(incident.createdAt)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={incident.status} />
                  </TableCell>
                  {canDelete && (
                    <DeleteRowCell
                      label={`Borrar incidencia ${incident.incidentNumber}`}
                      title={`¿Borrar la incidencia ${incident.incidentNumber}?`}
                      description="Se borrará la incidencia."
                      onDelete={async () => {
                        await deleteIncidentsIncidentId(incident.id);
                        await query.mutate();
                      }}
                    />
                  )}
                  <RowChevron />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </PageFrame>
  );
}
