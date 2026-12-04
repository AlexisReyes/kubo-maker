import type { Prisma } from "@prisma/client";
import { formatDocumentFolio, formatProductionFolio } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";

type Tx = Prisma.TransactionClient;
type SequenceKey = "quotes" | "orders" | "production_orders";

export async function nextDocumentFolio(tx: Tx, key: SequenceKey): Promise<string> {
  const rows = await tx.$queryRaw<{ key: string; next_value: number }[]>`
    SELECT "key", "next_value"
    FROM "document_sequences"
    WHERE "key" = ${key}
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) {
    throw apiError("conflict", "sequence_missing", `Document sequence ${key} is missing.`);
  }
  const value = row.next_value;
  await tx.documentSequence.update({
    where: { key },
    data: { nextValue: value + 1 },
  });
  if (key === "production_orders") return formatProductionFolio(value);
  return formatDocumentFolio(key === "quotes" ? "COT" : "PED", value);
}
