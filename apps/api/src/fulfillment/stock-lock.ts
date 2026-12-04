import { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function lockFinishedRows(
  tx: Tx,
  productIds: readonly string[],
  orderItemIds: readonly string[],
): Promise<void> {
  const products = [...new Set(productIds)].sort();
  const items = [...new Set(orderItemIds)].sort();
  if (products.length > 0) {
    const idList = Prisma.join(products.map((id) => Prisma.sql`CAST(${id} AS uuid)`));
    await tx.$queryRaw`
      SELECT "id" FROM "products"
      WHERE "id" IN (${idList})
      ORDER BY "id" ASC
      FOR UPDATE
    `;
  }
  if (items.length > 0) {
    const idList = Prisma.join(items.map((id) => Prisma.sql`CAST(${id} AS uuid)`));
    await tx.$queryRaw`
      SELECT "id" FROM "order_items"
      WHERE "id" IN (${idList})
      ORDER BY "id" ASC
      FOR UPDATE
    `;
  }
}
