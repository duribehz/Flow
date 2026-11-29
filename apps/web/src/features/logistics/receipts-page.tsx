import { useNavigate } from "@tanstack/react-router";

import { useGetReceipts } from "@/api/generated/receipts/receipts";
import { ApiError } from "@/api/http-client";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { StatusBadge } from "@/components/operational/status-badge";
import { Card } from "@/components/ui/card";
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
        <Card className="gap-0 py-0 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>RECEPCIÓN</TableHead>
                <TableHead>SUCURSAL</TableHead>
                <TableHead>FECHA OPERATIVA</TableHead>
                <TableHead className="hidden md:table-cell">INICIADA</TableHead>
                <TableHead>ESTADO</TableHead>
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
                  <TableCell className="font-semibold">{receipt.receiptNumber}</TableCell>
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </PageFrame>
  );
}
