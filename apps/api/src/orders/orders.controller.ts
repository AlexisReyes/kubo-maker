import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_ORDERS_READ, PERMISSION_QUOTES_MANAGE } from "@kubo-maker/shared";
import { parseLimit, parseOffset } from "../http/catalog-validation";
import { parseDirectOrder } from "../http/commerce-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { OrdersService } from "./orders.service";

@Controller("orders")
@UseGuards(SessionGuard, PermissionGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @RequirePermission(PERMISSION_ORDERS_READ)
  list(
    @Query("customerId") customerId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.orders.list({
      customerId: customerId ? parseUuid(customerId, "Customer") : undefined,
      status,
      limit: parseLimit(limit, 20),
      offset: parseOffset(offset),
    });
  }

  @Post()
  @RequirePermission(PERMISSION_QUOTES_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return this.orders.createDirect(request.user, parseDirectOrder(body));
  }

  @Get(":id")
  @RequirePermission(PERMISSION_ORDERS_READ)
  get(@Param("id") id: string) {
    return this.orders.get(parseUuid(id, "Order"));
  }
}
