import type { Prisma } from "@prisma/client";
import { CostingError, calculateDocumentTotals } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";
import type { DiscountBody } from "../http/commerce-validation";

type Tx = Prisma.TransactionClient;

export async function assertActiveCustomer(tx: Tx, customerId: string): Promise<{ id: string; name: string }> {
  const customer = await tx.customer.findUnique({ where: { id: customerId } });
  if (!customer?.isActive) {
    throw apiError("not_found", "not_found", "Customer does not exist.");
  }
  return { id: customer.id, name: customer.name };
}

export async function resolveDocumentLine(
  tx: Tx,
  item: { productId: string | null; variantId: string | null; description: string },
): Promise<{ description: string; skuSnapshot: string | null }> {
  let skuSnapshot: string | null = null;
  let description = item.description;
  if (item.variantId) {
    const variant = await tx.productVariant.findUnique({
      where: { id: item.variantId },
      include: { product: true },
    });
    if (!variant?.isActive || !variant.product.isActive) {
      throw apiError("not_found", "not_found", "Variant does not exist.");
    }
    if (item.productId && item.productId !== variant.productId) {
      throw apiError("bad_request", "validation", "Variant does not belong to the product.");
    }
    skuSnapshot = variant.sku;
    if (!description) description = `${variant.product.name} — ${variant.name}`;
  } else if (item.productId) {
    const product = await tx.product.findUnique({ where: { id: item.productId } });
    if (!product?.isActive) {
      throw apiError("not_found", "not_found", "Product does not exist.");
    }
    skuSnapshot = product.sku;
    if (!description) description = product.name;
  }
  return { description, skuSnapshot };
}

export function documentTotalsOrThrow(
  lines: Array<{ quantity: string; unitPrice: string; discount: DiscountBody }>,
  documentDiscount: DiscountBody,
) {
  try {
    return calculateDocumentTotals(lines, documentDiscount);
  } catch (error) {
    if (error instanceof CostingError) {
      throw apiError("bad_request", error.code, error.message);
    }
    throw error;
  }
}
