import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_CUSTOMERS_MANAGE, PERMISSION_CUSTOMERS_READ } from "@kubo-maker/shared";
import {
  parseBooleanQuery,
  parseCreateCustomer,
  parseIsActiveBody,
  parseLimit,
  parseOffset,
  parseUpdateCustomer,
} from "../http/catalog-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { CustomersService } from "./customers.service";

@Controller("customers")
@UseGuards(SessionGuard, PermissionGuard)
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermission(PERMISSION_CUSTOMERS_READ)
  list(
    @Query("q") q?: string,
    @Query("includeInactive") includeInactive?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.customers.list({
      q,
      includeInactive: parseBooleanQuery(includeInactive),
      limit: parseLimit(limit),
      offset: parseOffset(offset),
    });
  }

  @Get(":id/history")
  @RequirePermission(PERMISSION_CUSTOMERS_READ)
  history(@Param("id") id: string) {
    return this.customers.history(parseUuid(id, "Customer"));
  }

  @Get(":id")
  @RequirePermission(PERMISSION_CUSTOMERS_READ)
  get(@Param("id") id: string) {
    return this.customers.get(parseUuid(id, "Customer"));
  }

  @Post()
  @RequirePermission(PERMISSION_CUSTOMERS_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.customers.create(this.actor(request), parseCreateCustomer(body));
  }

  @Patch(":id")
  @RequirePermission(PERMISSION_CUSTOMERS_MANAGE)
  update(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.customers.update(this.actor(request), parseUuid(id, "Customer"), parseUpdateCustomer(body));
  }

  @Patch(":id/active")
  @RequirePermission(PERMISSION_CUSTOMERS_MANAGE)
  setActive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.customers.setActive(
      this.actor(request),
      parseUuid(id, "Customer"),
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
