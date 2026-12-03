import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_INVENTORY_MANAGE, PERMISSION_INVENTORY_READ } from "@kubo-maker/shared";
import { parseLimit, parseOffset } from "../http/catalog-validation";
import { parseAdjustment, parseConsumption } from "../http/inventory-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { InventoryService } from "./inventory.service";

@Controller("inventory")
@UseGuards(SessionGuard, PermissionGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get("stock")
  @RequirePermission(PERMISSION_INVENTORY_READ)
  stock() {
    return this.inventory.stock();
  }

  @Get("movements")
  @RequirePermission(PERMISSION_INVENTORY_READ)
  movements(
    @Query("materialId") materialId?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.inventory.movements(
      materialId === undefined ? undefined : parseUuid(materialId, "Material"),
      parseLimit(limit),
      parseOffset(offset),
    );
  }

  @Post("consumptions")
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  consume(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.inventory.consume(this.actor(request), parseConsumption(body));
  }

  @Post("adjustments")
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  adjust(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.inventory.adjust(this.actor(request), parseAdjustment(body));
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
