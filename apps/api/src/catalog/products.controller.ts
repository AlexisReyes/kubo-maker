import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { PERMISSION_CATALOG_MANAGE, PERMISSION_CATALOG_READ } from "@kubo-maker/shared";
import type { Response } from "express";
import { memoryStorage } from "multer";
import {
  parseBooleanQuery,
  parseCreateProduct,
  parseCreateVariant,
  parseIsActiveBody,
  parseLimit,
  parseOffset,
  parseProductType,
  parseUpdateProduct,
  parseUpdateVariant,
} from "../http/catalog-validation";
import { apiError } from "../http/api-error";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { MAX_IMAGE_BYTES } from "../storage/storage.port";
import { ProductsService } from "./products.service";

@Controller("products")
@UseGuards(SessionGuard, PermissionGuard)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermission(PERMISSION_CATALOG_READ)
  list(
    @Query("q") q?: string,
    @Query("categoryId") categoryId?: string,
    @Query("productType") productType?: string,
    @Query("includeInactive") includeInactive?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.products.list({
      q,
      categoryId: categoryId ? parseUuid(categoryId, "Category") : undefined,
      productType: productType
        ? parseProductType(productType)
        : undefined,
      includeInactive: parseBooleanQuery(includeInactive),
      limit: parseLimit(limit),
      offset: parseOffset(offset),
    });
  }

  @Get(":id")
  @RequirePermission(PERMISSION_CATALOG_READ)
  get(@Param("id") id: string) {
    return this.products.get(parseUuid(id, "Product"));
  }

  @Post()
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.products.create(this.actor(request), parseCreateProduct(body));
  }

  @Patch(":id")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  update(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.products.update(this.actor(request), parseUuid(id, "Product"), parseUpdateProduct(body));
  }

  @Patch(":id/active")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  setActive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.products.setActive(
      this.actor(request),
      parseUuid(id, "Product"),
      parseIsActiveBody(body).isActive,
    );
  }

  @Post(":id/variants")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  createVariant(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.products.createVariant(
      this.actor(request),
      parseUuid(id, "Product"),
      parseCreateVariant(body),
    );
  }

  @Patch(":id/variants/:variantId")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  updateVariant(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("variantId") variantId: string,
    @Body() body: unknown,
  ) {
    return this.products.updateVariant(
      this.actor(request),
      parseUuid(id, "Product"),
      parseUuid(variantId, "Variant"),
      parseUpdateVariant(body),
    );
  }

  @Patch(":id/variants/:variantId/active")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  setVariantActive(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("variantId") variantId: string,
    @Body() body: unknown,
  ) {
    return this.products.setVariantActive(
      this.actor(request),
      parseUuid(id, "Product"),
      parseUuid(variantId, "Variant"),
      parseIsActiveBody(body).isActive,
    );
  }

  @Post(":id/images")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: MAX_IMAGE_BYTES },
    }),
  )
  uploadImage(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body("variantId") variantId?: string,
  ) {
    if (!file) {
      throw apiError("bad_request", "validation", "Image file is required.");
    }
    return this.products.uploadImage(
      this.actor(request),
      parseUuid(id, "Product"),
      file,
      variantId ? parseUuid(variantId, "Variant") : null,
    );
  }

  @Delete(":id/images/:imageId")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  async deleteImage(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("imageId") imageId: string,
  ) {
    await this.products.deleteImage(
      this.actor(request),
      parseUuid(id, "Product"),
      parseUuid(imageId, "Image"),
    );
    return { ok: true };
  }

  @Get(":id/images/:imageId/content")
  @RequirePermission(PERMISSION_CATALOG_READ)
  async downloadImage(
    @Param("id") id: string,
    @Param("imageId") imageId: string,
    @Res() response: Response,
  ) {
    const file = await this.products.openImage(parseUuid(id, "Product"), parseUuid(imageId, "Image"));
    response.setHeader("content-type", file.contentType);
    response.setHeader("content-disposition", `inline; filename="${file.filename.replace(/"/g, "")}"`);
    file.stream.pipe(response);
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) {
      throw new Error("Authenticated user is missing.");
    }
    return request.user;
  }
}
