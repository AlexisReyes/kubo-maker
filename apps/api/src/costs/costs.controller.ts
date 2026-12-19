import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import {
  PERMISSION_COSTS_CALCULATE,
  PERMISSION_COSTS_MANAGE,
  PERMISSION_COSTS_READ,
  PERMISSION_PRODUCTION_MANAGE,
  PERMISSION_PRODUCTION_READ,
} from "@kubo-maker/shared";
import { parseBooleanQuery, parseIsActiveBody, parseLimit, parseOffset } from "../http/catalog-validation";
import {
  parseCalculation,
  parseCostSettings,
  parseCreatePrinter,
  parseMarginOverride,
  parseUpdatePrinter,
} from "../http/inventory-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { CostsService } from "./costs.service";

@Controller("costs")
@UseGuards(SessionGuard, PermissionGuard)
export class CostsController {
  constructor(private readonly costs: CostsService) {}

  @Get("printers")
  @RequirePermission(PERMISSION_PRODUCTION_READ, PERMISSION_COSTS_READ)
  listPrinters(@Query("includeInactive") includeInactive?: string) {
    return this.costs.listPrinters(parseBooleanQuery(includeInactive));
  }

  @Post("printers")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  createPrinter(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.costs.createPrinter(this.actor(request), parseCreatePrinter(body));
  }

  @Patch("printers/:id")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  updatePrinter(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.costs.updatePrinter(this.actor(request), parseUuid(id, "Printer"), parseUpdatePrinter(body));
  }

  @Patch("printers/:id/active")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  setPrinterActive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.costs.setPrinterActive(this.actor(request), parseUuid(id, "Printer"), parseIsActiveBody(body).isActive);
  }

  @Get("settings")
  @RequirePermission(PERMISSION_COSTS_READ)
  listSettings() {
    return this.costs.listSettings();
  }

  @Post("settings")
  @RequirePermission(PERMISSION_COSTS_MANAGE)
  createSettings(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.costs.createSettings(this.actor(request), parseCostSettings(body));
  }

  @Get("margins")
  @RequirePermission(PERMISSION_COSTS_READ)
  listMargins() {
    return this.costs.listMargins();
  }

  @Post("margins")
  @RequirePermission(PERMISSION_COSTS_MANAGE)
  createMargin(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.costs.createMargin(this.actor(request), parseMarginOverride(body));
  }

  @Get("calculations")
  @RequirePermission(PERMISSION_COSTS_READ)
  listCalculations(
    @Query("productId") productId?: string,
    @Query("variantId") variantId?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.costs.listCalculations(
      productId === undefined ? undefined : parseUuid(productId, "Product"),
      variantId === undefined ? undefined : parseUuid(variantId, "Variant"),
      parseLimit(limit, 20),
      parseOffset(offset),
    );
  }

  @Post("calculations")
  @RequirePermission(PERMISSION_COSTS_CALCULATE)
  calculate(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.costs.calculate(this.actor(request), parseCalculation(body));
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
