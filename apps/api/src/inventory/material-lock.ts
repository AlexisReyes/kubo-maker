import { Prisma } from "@prisma/client";
import { apiError } from "../http/api-error";

type Tx = Prisma.TransactionClient;

const transactionOptions = { timeout: 20_000 };

export async function stockMaterialIds(tx: Tx, materialId: string): Promise<string[]> {
  const rows = await tx.$queryRaw<Array<{ material_id: string }>>`
    SELECT DISTINCT other."material_id"
    FROM "cost_profile_materials" AS mine
    JOIN "cost_profile_materials" AS other ON other."cost_profile_id" = mine."cost_profile_id"
    WHERE mine."material_id" = CAST(${materialId} AS uuid)
  `;
  return [...new Set([materialId, ...rows.map((row) => row.material_id)])];
}

export async function lockMaterialRows(tx: Tx, materialIds: readonly string[]): Promise<void> {
  const ids = [...new Set(materialIds)].sort();
  if (ids.length === 0) return;
  const idList = Prisma.join(ids.map((id) => Prisma.sql`CAST(${id} AS uuid)`));
  await tx.$queryRaw`
    SELECT "id" FROM "materials"
    WHERE "id" IN (${idList})
    ORDER BY "id" ASC
    FOR UPDATE
  `;
}

export function isInventoryDeadlock(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; meta?: { code?: unknown } };
  return record.code === "P2034" || record.code === "40P01" || record.meta?.code === "40P01";
}

export async function runStockTransaction<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isInventoryDeadlock(error)) {
      throw apiError("conflict", "inventory_busy", "Inventory is busy. Retry the operation.");
    }
    throw error;
  }
}

export { transactionOptions };
