import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type FinishedPosition = {
  productId: string | null;
  variantId: string | null;
  orderItemId: string | null;
  scope: "reserved" | "free";
  sku: string | null;
  name: string;
  onHand: string;
};

export type FinishedMovement = {
  id: string;
  movementType: string;
  quantity: string;
  sku: string | null;
  name: string;
  createdAt: string;
};

function scopeLabel(scope: FinishedPosition["scope"]): string {
  return scope === "reserved" ? "Apartado" : "Libre";
}

function movementLabel(movementType: string): string {
  return movementType === "IN_QUALITY" ? "Entrada" : "Salida";
}

export function FinishedAdmin({
  positions,
  movements,
}: {
  positions: FinishedPosition[];
  movements: FinishedMovement[];
}) {
  return (
    <section className="grid gap-4">
      <PageHeader
        title="Terminados"
        description="Existencia apartada para cada partida y existencia libre del catálogo."
      />
      {positions.length === 0 ? (
        <EmptyState message="Todavía no hay productos terminados." />
      ) : (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Alcance</TableHead>
                  <TableHead className="text-right">Existencia</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((position) => (
                  <TableRow key={`${position.scope}:${position.orderItemId ?? position.productId}:${position.variantId ?? ""}`}>
                    <TableCell className="font-medium">{position.name}</TableCell>
                    <TableCell>{position.sku ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{scopeLabel(position.scope)}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{position.onHand}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <h2 className="text-lg font-bold">Movimientos</h2>
      {movements.length === 0 ? (
        <EmptyState message="No hay entradas ni salidas." />
      ) : (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-right">Cantidad</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell>{new Date(movement.createdAt).toLocaleString("es-MX")}</TableCell>
                    <TableCell>{movementLabel(movement.movementType)}</TableCell>
                    <TableCell>{movement.name}</TableCell>
                    <TableCell className="text-right">{movement.quantity}</TableCell>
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
