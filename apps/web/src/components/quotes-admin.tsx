import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type QuoteSummary = {
  id: string;
  folio: string;
  customerId: string;
  customerName?: string;
  status: string;
  total: string;
  validUntil: string | null;
  createdAt: string;
};

export type ManagedCustomerOption = {
  id: string;
  name: string;
  isActive: boolean;
};

export type ManagedProductOption = {
  id: string;
  name: string;
  sku: string;
  salePrice: string;
  isActive: boolean;
};

export function QuotesAdmin({
  quotes,
  canManage,
}: {
  quotes: QuoteSummary[];
  canManage: boolean;
}) {
  return (
    <section className="grid gap-4">
      <PageHeader
        title="Cotizaciones"
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/panel/quotes/new">
                <PlusIcon />
                Nueva cotización
              </Link>
            </Button>
          ) : null
        }
      />

      {quotes.length === 0 ? (
        <EmptyState message="No hay cotizaciones todavía." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.map((quote) => (
                  <TableRow key={quote.id}>
                    <TableCell>
                      <Link href={`/panel/quotes/${quote.id}`} className="font-medium hover:underline">
                        {quote.folio}
                      </Link>
                    </TableCell>
                    <TableCell>{quote.customerName ?? quote.customerId}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{quote.status}</Badge>
                    </TableCell>
                    <TableCell>${quote.total}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
