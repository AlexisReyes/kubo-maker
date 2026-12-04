import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { PERMISSION_ORDERS_READ } from "@kubo-maker/shared";
import { parseLimit, parseOffset } from "../http/catalog-validation";
import { parseUuid } from "../http/validation";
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

  @Get(":id")
  @RequirePermission(PERMISSION_ORDERS_READ)
  get(@Param("id") id: string) {
    return this.orders.get(parseUuid(id, "Order"));
  }
}
