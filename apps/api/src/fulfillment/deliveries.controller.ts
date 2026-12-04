import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_DELIVERIES_MANAGE, PERMISSION_DELIVERIES_READ } from "@kubo-maker/shared";
import { parseLimit } from "../http/catalog-validation";
import { parseCreateDelivery } from "../http/fulfillment-validation";
import { apiError } from "../http/api-error";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { DeliveriesService } from "./deliveries.service";

@Controller("deliveries")
@UseGuards(SessionGuard, PermissionGuard)
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Get("ready")
  @RequirePermission(PERMISSION_DELIVERIES_READ)
  ready(@Query("limit") limit?: string) {
    return this.deliveries.ready(parseLimit(limit, 50));
  }

  @Get()
  @RequirePermission(PERMISSION_DELIVERIES_READ)
  list(@Query("limit") limit?: string) {
    return this.deliveries.list(parseLimit(limit, 50));
  }

  @Get(":id")
  @RequirePermission(PERMISSION_DELIVERIES_READ)
  get(@Param("id") id: string) {
    return this.deliveries.get(parseUuid(id, "Delivery"));
  }

  @Post()
  @RequirePermission(PERMISSION_DELIVERIES_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    if (!request.user) throw apiError("unauthorized", "unauthenticated", "Sign in to continue.");
    return this.deliveries.create(request.user, parseCreateDelivery(body));
  }
}
