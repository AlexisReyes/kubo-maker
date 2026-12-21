import type { Category, Product, ProductImage, ProductVariant } from "@prisma/client";
import { Prisma } from "@prisma/client";

export type PublicCategory = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PublicImage = {
  id: string;
  productId: string;
  variantId: string | null;
  filename: string;
  sortOrder: number;
  createdAt: string;
  downloadPath: string;
};

export type PublicVariant = {
  id: string;
  productId: string;
  name: string;
  sku: string;
  salePrice: string | null;
  suggestedPrice: string | null;
  distributorPrice: string | null;
  effectiveSalePrice: string;
  effectiveDistributorPrice: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  images: PublicImage[];
};

export type PublicProduct = {
  id: string;
  categoryId: string;
  category: { id: string; name: string };
  name: string;
  description: string | null;
  characteristics: string | null;
  sku: string;
  salePrice: string;
  unitCost: string | null;
  suggestedPrice: string | null;
  distributorPrice: string | null;
  productType: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  variants: PublicVariant[];
  images: PublicImage[];
};

function money(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(2);
}

export function presentCategory(category: Category): PublicCategory {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    isActive: category.isActive,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

export function presentImage(image: ProductImage): PublicImage {
  return {
    id: image.id,
    productId: image.productId,
    variantId: image.variantId,
    filename: image.filename,
    sortOrder: image.sortOrder,
    createdAt: image.createdAt.toISOString(),
    downloadPath: `/api/v1/products/${image.productId}/images/${image.id}/content`,
  };
}

export function presentVariant(
  variant: ProductVariant & { images?: ProductImage[] },
  product: Pick<Product, "salePrice" | "distributorPrice">,
): PublicVariant {
  const salePrice = variant.salePrice === null ? null : money(variant.salePrice);
  const distributorPrice = variant.distributorPrice === null ? null : money(variant.distributorPrice);
  const productDistributorPrice = product.distributorPrice === null ? null : money(product.distributorPrice);
  return {
    id: variant.id,
    productId: variant.productId,
    name: variant.name,
    sku: variant.sku,
    salePrice,
    suggestedPrice: variant.suggestedPrice === null ? null : money(variant.suggestedPrice),
    distributorPrice,
    effectiveSalePrice: salePrice ?? money(product.salePrice),
    effectiveDistributorPrice: distributorPrice ?? productDistributorPrice,
    isActive: variant.isActive,
    createdAt: variant.createdAt.toISOString(),
    updatedAt: variant.updatedAt.toISOString(),
    images: (variant.images ?? []).map(presentImage),
  };
}

export function presentProduct(
  product: Product & {
    category: Pick<Category, "id" | "name">;
    variants?: Array<ProductVariant & { images?: ProductImage[] }>;
    images?: ProductImage[];
  },
): PublicProduct {
  const productImages = (product.images ?? []).filter((image) => image.variantId === null);
  return {
    id: product.id,
    categoryId: product.categoryId,
    category: { id: product.category.id, name: product.category.name },
    name: product.name,
    description: product.description,
    characteristics: product.characteristics,
    sku: product.sku,
    salePrice: money(product.salePrice),
    unitCost: product.unitCost === null ? null : money(product.unitCost),
    suggestedPrice: product.suggestedPrice === null ? null : money(product.suggestedPrice),
    distributorPrice: product.distributorPrice === null ? null : money(product.distributorPrice),
    productType: product.productType,
    isActive: product.isActive,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    variants: (product.variants ?? []).map((variant) => presentVariant(variant, product)),
    images: productImages.map(presentImage),
  };
}
