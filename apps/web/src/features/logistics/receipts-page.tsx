import { useNavigate } from "@tanstack/react-router";

import { deleteReceiptsReceiptId, useGetReceipts } from "@/api/generated/receipts/receipts";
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
import { formatDate, formatDateTime } from "@/lib/operational-format";
import { EmptyState, ErrorState, LoadingState } from "./logistics-ui";

export function ReceiptsPage() {
  const navigate = useNavigate();
  const query = useGetReceipts<ApiError>();
  const canDelete = useCanDeleteOperations();
  const receipts = query.data?.status === 200 ? query.data.data.data : [];

  return (
    <PageFrame>
      <PageHeader
        title="Recepciones"
        description="Registra la revisión física de los pedidos enviados y sus incidencias."
      />
      {query.isLoading && <LoadingState label="Cargando recepciones…" />}
      {!query.isLoading && query.error && (
        <ErrorState error={query.error} onRetry={() => void query.mutate()} />
      )}
      {!query.isLoading && !query.error && receipts.length === 0 && (
        <EmptyState
          title="Aún no hay recepciones"
          description="Las recepciones aparecerán aquí al enviar un pedido."
        />
      )}
      {!query.isLoading && !query.error && receipts.length > 0 && (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Recepción</TableHead>
                <TableHead>Sucursal</TableHead>
                <TableHead>Fecha operativa</TableHead>
                <TableHead className="hidden md:table-cell">Iniciada</TableHead>
                <TableHead>Estado</TableHead>
                {canDelete && <DeleteColumnHead />}
                <RowChevronHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {receipts.map((receipt) => (
                <TableRow
                  key={receipt.id}
                  className="cursor-pointer"
                  onClick={() =>
                    void navigate({
                      to: "/receipts/$receiptId",
                      params: { receiptId: receipt.id },
                    })
                  }
                >
                  <TableCell className="font-medium">{receipt.receiptNumber}</TableCell>
                  <TableCell className="text-sm">{receipt.branch.name}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatDate(receipt.businessDate)}
                  </TableCell>
                  <TableCell className="hidden text-sm whitespace-nowrap md:table-cell">
                    {formatDateTime(receipt.startedAt)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={receipt.status} />
                  </TableCell>
                  {canDelete && (
                    <DeleteRowCell
                      label={`Borrar recepción ${receipt.receiptNumber}`}
                      title={`¿Borrar la recepción ${receipt.receiptNumber}?`}
                      description="Se borrarán la recepción, sus incidencias y la entrada de inventario que registró."
                      onDelete={async () => {
                        await deleteReceiptsReceiptId(receipt.id);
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
