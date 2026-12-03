import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_INVENTORY_MANAGE, PERMISSION_INVENTORY_READ } from "@kubo-maker/shared";
import { parseBooleanQuery, parseIsActiveBody } from "../http/catalog-validation";
import { parseCreateLot, parseCreateMaterial, parseUpdateMaterial } from "../http/inventory-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { MaterialsService } from "./materials.service";

@Controller("materials")
@UseGuards(SessionGuard, PermissionGuard)
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Get()
  @RequirePermission(PERMISSION_INVENTORY_READ)
  list(@Query("includeInactive") includeInactive?: string) {
    return this.materials.list(parseBooleanQuery(includeInactive));
  }

  @Post()
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.materials.create(this.actor(request), parseCreateMaterial(body));
  }

  @Get(":id")
  @RequirePermission(PERMISSION_INVENTORY_READ)
  get(@Param("id") id: string) {
    return this.materials.get(parseUuid(id, "Material"));
  }

  @Patch(":id")
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  update(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.materials.update(this.actor(request), parseUuid(id, "Material"), parseUpdateMaterial(body));
  }

  @Patch(":id/active")
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  setActive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.materials.setActive(this.actor(request), parseUuid(id, "Material"), parseIsActiveBody(body).isActive);
  }

  @Post(":id/lots")
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  receive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.materials.receive(this.actor(request), parseUuid(id, "Material"), parseCreateLot(body));
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
