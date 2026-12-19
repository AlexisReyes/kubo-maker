import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_FINISHED_INVENTORY_MANAGE, PERMISSION_FINISHED_INVENTORY_READ } from "@kubo-maker/shared";
import { parseLimit } from "../http/catalog-validation";
import { parseFinishedReceipt } from "../http/fulfillment-validation";
import { apiError } from "../http/api-error";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { FinishedInventoryService } from "./finished-inventory.service";

@Controller("finished-inventory")
@UseGuards(SessionGuard, PermissionGuard)
export class FinishedInventoryController {
  constructor(private readonly inventory: FinishedInventoryService) {}

  @Get()
  @RequirePermission(PERMISSION_FINISHED_INVENTORY_READ)
  list() {
    return this.inventory.list();
  }

  @Get("movements")
  @RequirePermission(PERMISSION_FINISHED_INVENTORY_READ)
  movements(
    @Query("productId") productId?: string,
    @Query("orderItemId") orderItemId?: string,
    @Query("limit") limit?: string,
  ) {
    return this.inventory.movements({
      productId: productId ? parseUuid(productId, "Product") : undefined,
      orderItemId: orderItemId ? parseUuid(orderItemId, "Order item") : undefined,
      limit: parseLimit(limit, 50),
    });
  }

  @Post("receipts")
  @RequirePermission(PERMISSION_FINISHED_INVENTORY_MANAGE)
  receive(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    if (!request.user) throw apiError("unauthorized", "unauthenticated", "Sign in to continue.");
    return this.inventory.receive(request.user, parseFinishedReceipt(body));
  }
}
