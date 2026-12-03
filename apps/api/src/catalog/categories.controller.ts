import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_CATALOG_MANAGE, PERMISSION_CATALOG_READ } from "@kubo-maker/shared";
import {
  parseBooleanQuery,
  parseCreateCategory,
  parseIsActiveBody,
  parseUpdateCategory,
} from "../http/catalog-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { CategoriesService } from "./categories.service";

@Controller("categories")
@UseGuards(SessionGuard, PermissionGuard)
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermission(PERMISSION_CATALOG_READ)
  list(@Query("includeInactive") includeInactive?: string) {
    return this.categories.list(parseBooleanQuery(includeInactive));
  }

  @Post()
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.categories.create(this.actor(request), parseCreateCategory(body));
  }

  @Patch(":id")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  update(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.categories.update(this.actor(request), parseUuid(id, "Category"), parseUpdateCategory(body));
  }

  @Patch(":id/active")
  @RequirePermission(PERMISSION_CATALOG_MANAGE)
  setActive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.categories.setActive(
      this.actor(request),
      parseUuid(id, "Category"),
      parseIsActiveBody(body).isActive,
    );
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) {
      throw new Error("Authenticated user is missing.");
    }
    return request.user;
  }
}
