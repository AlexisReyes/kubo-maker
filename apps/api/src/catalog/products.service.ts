import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PRODUCT_TYPE_CUSTOM, type ProductType } from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import {
  detectImage,
  MAX_IMAGE_BYTES,
  OBJECT_STORAGE,
  type ObjectStorage,
} from "../storage/storage.port";
import {
  presentImage,
  presentProduct,
  presentVariant,
  type PublicImage,
  type PublicProduct,
  type PublicVariant,
} from "./catalog-views";

function distributorPriceNotAllowed() {
  return apiError("bad_request", "validation", "Distributor price applies only to own products.");
}

function resolveDistributorPriceUpdate(
  existing: { productType: string; salePrice: Prisma.Decimal; distributorPrice: Prisma.Decimal | null },
  changes: { salePrice?: string; distributorPrice?: string | null },
  nextType: string,
): Prisma.Decimal | string | null | undefined {
  if (nextType === PRODUCT_TYPE_CUSTOM) return null;
  if (changes.distributorPrice !== undefined) return changes.distributorPrice;
  if (existing.productType === PRODUCT_TYPE_CUSTOM) return changes.salePrice ?? existing.salePrice;
  return undefined;
}

const productInclude = {
  category: { select: { id: true, name: true } },
  variants: {
    orderBy: { name: "asc" as const },
    include: { images: { orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }] } },
  },
  images: { orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }] },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  async list(input: {
    q?: string;
    categoryId?: string;
    productType?: ProductType;
    includeInactive: boolean;
    limit: number;
    offset: number;
  }): Promise<{ products: PublicProduct[]; total: number }> {
    const term = input.q?.trim();
    const where: Prisma.ProductWhereInput = {
      ...(input.includeInactive ? {} : { isActive: true }),
      ...(input.categoryId ? { categoryId: input.categoryId } : {}),
      ...(input.productType ? { productType: input.productType } : {}),
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { sku: { contains: term, mode: "insensitive" } },
              { variants: { some: { sku: { contains: term, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };
    const [total, products] = await this.prisma.client.$transaction([
      this.prisma.client.product.count({ where }),
      this.prisma.client.product.findMany({
        where,
        include: productInclude,
        orderBy: { name: "asc" },
        take: input.limit,
        skip: input.offset,
      }),
    ]);
    return { total, products: products.map(presentProduct) };
  }

  async get(productId: string): Promise<PublicProduct> {
    const product = await this.prisma.client.product.findUnique({
      where: { id: productId },
      include: productInclude,
    });
    if (!product) {
      throw apiError("not_found", "not_found", "Product does not exist.");
    }
    return presentProduct(product);
  }

  async create(
    actor: AuthenticatedUser,
    input: {
      categoryId: string;
      name: string;
      description: string | null;
      characteristics: string | null;
      sku: string;
      salePrice: string;
      unitCost: string | null;
      distributorPrice: string | null;
      productType: ProductType;
    },
  ): Promise<PublicProduct> {
    if (input.productType === PRODUCT_TYPE_CUSTOM && input.distributorPrice !== null) {
      throw distributorPriceNotAllowed();
    }
    await this.assertCategory(input.categoryId);
    await this.assertSkuAvailable(input.sku);
    return this.prisma.client.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          categoryId: input.categoryId,
          name: input.name,
          description: input.description,
          characteristics: input.characteristics,
          sku: input.sku,
          salePrice: input.salePrice,
          unitCost: input.unitCost,
          distributorPrice:
            input.productType === PRODUCT_TYPE_CUSTOM ? null : (input.distributorPrice ?? input.salePrice),
          productType: input.productType,
        },
        include: productInclude,
      });
      const presented = presentProduct(product);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "product.created",
        entityType: "product",
        entityId: product.id,
        newData: presented,
      });
      return presented;
    });
  }

  async update(
    actor: AuthenticatedUser,
    productId: string,
    changes: {
      categoryId?: string;
      name?: string;
      description?: string | null;
      characteristics?: string | null;
      sku?: string;
      salePrice?: string;
      unitCost?: string | null;
      distributorPrice?: string | null;
      productType?: ProductType;
    },
  ): Promise<PublicProduct> {
    if (changes.categoryId) {
      await this.assertCategory(changes.categoryId);
    }
    if (changes.sku) {
      await this.assertSkuAvailable(changes.sku, { excludeProductId: productId });
    }
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id: productId },
        include: productInclude,
      });
      if (!existing) {
        throw apiError("not_found", "not_found", "Product does not exist.");
      }
      const nextType = changes.productType ?? existing.productType;
      if (nextType === PRODUCT_TYPE_CUSTOM && changes.distributorPrice != null) {
        throw distributorPriceNotAllowed();
      }
      if (nextType === PRODUCT_TYPE_CUSTOM && existing.productType !== PRODUCT_TYPE_CUSTOM) {
        await tx.productVariant.updateMany({ where: { productId }, data: { distributorPrice: null } });
      }
      const product = await tx.product.update({
        where: { id: productId },
        data: {
          categoryId: changes.categoryId,
          name: changes.name,
          description: changes.description,
          characteristics: changes.characteristics,
          sku: changes.sku,
          salePrice: changes.salePrice,
          unitCost: changes.unitCost,
          distributorPrice: resolveDistributorPriceUpdate(existing, changes, nextType),
          productType: changes.productType,
        },
        include: productInclude,
      });
      const presented = presentProduct(product);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "product.updated",
        entityType: "product",
        entityId: product.id,
        previousData: presentProduct(existing),
        newData: presented,
      });
      return presented;
    });
  }

  async setActive(actor: AuthenticatedUser, productId: string, isActive: boolean): Promise<PublicProduct> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id: productId },
        include: productInclude,
      });
      if (!existing) {
        throw apiError("not_found", "not_found", "Product does not exist.");
      }
      const product = await tx.product.update({
        where: { id: productId },
        data: { isActive },
        include: productInclude,
      });
      const presented = presentProduct(product);
      await this.audit.record(tx, {
        userId: actor.id,
        action: isActive ? "product.activated" : "product.deactivated",
        entityType: "product",
        entityId: product.id,
        previousData: presentProduct(existing),
        newData: presented,
      });
      return presented;
    });
  }

  async createVariant(
    actor: AuthenticatedUser,
    productId: string,
    input: { name: string; sku: string; salePrice: string | null; distributorPrice: string | null },
  ): Promise<PublicVariant> {
    await this.assertSkuAvailable(input.sku);
    return this.prisma.client.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) {
        throw apiError("not_found", "not_found", "Product does not exist.");
      }
      if (product.productType === PRODUCT_TYPE_CUSTOM && input.distributorPrice !== null) {
        throw distributorPriceNotAllowed();
      }
      const variant = await tx.productVariant.create({
        data: {
          productId,
          name: input.name,
          sku: input.sku,
          salePrice: input.salePrice,
          distributorPrice: input.distributorPrice,
        },
        include: { images: true },
      });
      const presented = presentVariant(variant, product);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "product_variant.created",
        entityType: "product_variant",
        entityId: variant.id,
        newData: presented,
      });
      return presented;
    });
  }

  async updateVariant(
    actor: AuthenticatedUser,
    productId: string,
    variantId: string,
    changes: { name?: string; sku?: string; salePrice?: string | null; distributorPrice?: string | null },
  ): Promise<PublicVariant> {
    if (changes.sku) {
      await this.assertSkuAvailable(changes.sku, { excludeVariantId: variantId });
    }
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        include: { images: true, product: true },
      });
      if (!existing) {
        throw apiError("not_found", "not_found", "Variant does not exist.");
      }
      if (existing.product.productType === PRODUCT_TYPE_CUSTOM && changes.distributorPrice != null) {
        throw distributorPriceNotAllowed();
      }
      const variant = await tx.productVariant.update({
        where: { id: variantId },
        data: {
          name: changes.name,
          sku: changes.sku,
          salePrice: changes.salePrice,
          distributorPrice: changes.distributorPrice,
        },
        include: { images: true },
      });
      const presented = presentVariant(variant, existing.product);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "product_variant.updated",
        entityType: "product_variant",
        entityId: variant.id,
        previousData: presentVariant(existing, existing.product),
        newData: presented,
      });
      return presented;
    });
  }

  async setVariantActive(
    actor: AuthenticatedUser,
    productId: string,
    variantId: string,
    isActive: boolean,
  ): Promise<PublicVariant> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        include: { images: true, product: true },
      });
      if (!existing) {
        throw apiError("not_found", "not_found", "Variant does not exist.");
      }
      const variant = await tx.productVariant.update({
        where: { id: variantId },
        data: { isActive },
        include: { images: true },
      });
      const presented = presentVariant(variant, existing.product);
      await this.audit.record(tx, {
        userId: actor.id,
        action: isActive ? "product_variant.activated" : "product_variant.deactivated",
        entityType: "product_variant",
        entityId: variant.id,
        previousData: presentVariant(existing, existing.product),
        newData: presented,
      });
      return presented;
    });
  }

  async uploadImage(
    actor: AuthenticatedUser,
    productId: string,
    file: { originalname: string; buffer: Buffer; size: number },
    variantId: string | null,
  ): Promise<PublicImage> {
    if (!file?.buffer) {
      throw apiError("bad_request", "validation", "Image file is required.");
    }
    if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
      throw apiError("bad_request", "validation", "Image must be at most 5 MiB.");
    }
    const detected = detectImage(file.buffer);
    if (!detected) {
      throw apiError("bad_request", "validation", "Image must be JPEG, PNG, or WebP.");
    }

    const product = await this.prisma.client.product.findUnique({ where: { id: productId } });
    if (!product) {
      throw apiError("not_found", "not_found", "Product does not exist.");
    }
    if (variantId) {
      const variant = await this.prisma.client.productVariant.findFirst({
        where: { id: variantId, productId },
      });
      if (!variant) {
        throw apiError("bad_request", "validation", "Variant does not belong to the product.");
      }
    }

    const imageId = randomUUID();
    const storageKey = `products/${productId}/${imageId}.${detected.extension}`;
    const filename = this.safeFilename(file.originalname, detected.extension);
    await this.storage.put(storageKey, file.buffer);

    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const maxSort = await tx.productImage.aggregate({
          where: { productId, variantId },
          _max: { sortOrder: true },
        });
        const image = await tx.productImage.create({
          data: {
            id: imageId,
            productId,
            variantId,
            storageKey,
            filename,
            sortOrder: (maxSort._max.sortOrder ?? -1) + 1,
          },
        });
        const presented = presentImage(image);
        await this.audit.record(tx, {
          userId: actor.id,
          action: "product_image.created",
          entityType: "product_image",
          entityId: image.id,
          newData: {
            ...presented,
            contentType: detected.contentType,
            byteLength: file.buffer.length,
            checksum: createHash("sha256").update(file.buffer).digest("hex"),
          },
        });
        return presented;
      });
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async deleteImage(actor: AuthenticatedUser, productId: string, imageId: string): Promise<void> {
    const image = await this.prisma.client.productImage.findFirst({
      where: { id: imageId, productId },
    });
    if (!image) {
      throw apiError("not_found", "not_found", "Image does not exist.");
    }
    await this.prisma.client.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { id: image.id } });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "product_image.deleted",
        entityType: "product_image",
        entityId: image.id,
        previousData: presentImage(image),
      });
    });
    await this.storage.delete(image.storageKey);
  }

  async openImage(productId: string, imageId: string): Promise<{
    stream: ReturnType<typeof createReadStream>;
    filename: string;
    contentType: string;
  }> {
    const image = await this.prisma.client.productImage.findFirst({
      where: { id: imageId, productId },
    });
    if (!image) {
      throw apiError("not_found", "not_found", "Image does not exist.");
    }
    const absolutePath = this.storage.resolve(image.storageKey);
    const extension = image.storageKey.split(".").pop()?.toLowerCase();
    const contentType =
      extension === "png"
        ? "image/png"
        : extension === "webp"
          ? "image/webp"
          : "image/jpeg";
    return {
      stream: createReadStream(absolutePath),
      filename: image.filename,
      contentType,
    };
  }

  private async assertCategory(categoryId: string): Promise<void> {
    const category = await this.prisma.client.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      throw apiError("bad_request", "validation", "Category does not exist.");
    }
  }

  private async assertSkuAvailable(
    sku: string,
    options: { excludeProductId?: string; excludeVariantId?: string } = {},
  ): Promise<void> {
    const product = await this.prisma.client.product.findFirst({
      where: {
        sku: { equals: sku, mode: "insensitive" },
        ...(options.excludeProductId ? { id: { not: options.excludeProductId } } : {}),
      },
      select: { id: true },
    });
    if (product) {
      throw apiError("conflict", "conflict", "SKU already exists.");
    }
    const variant = await this.prisma.client.productVariant.findFirst({
      where: {
        sku: { equals: sku, mode: "insensitive" },
        ...(options.excludeVariantId ? { id: { not: options.excludeVariantId } } : {}),
      },
      select: { id: true },
    });
    if (variant) {
      throw apiError("conflict", "conflict", "SKU already exists.");
    }
  }

  private safeFilename(original: string, extension: string): string {
    const base = original
      .replace(/[/\\]/g, "_")
      .replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/g, "_")
      .trim();
    const cleaned = base.length > 0 ? base.slice(0, 200) : `image.${extension}`;
    return cleaned.toLowerCase().endsWith(`.${extension}`) ? cleaned : `${cleaned}.${extension}`;
  }
}
