import { Body, Controller, Get, Put, Req, UseGuards } from "@nestjs/common";
import {
  PERMISSION_FINISHED_INVENTORY_MANAGE,
  PERMISSION_INVENTORY_MANAGE,
  PERMISSION_PRODUCTION_MANAGE,
} from "@kubo-maker/shared";
import { parseFinishedStockAlert, parseMaintenanceAlert, parseMaterialAlert } from "../http/alert-validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { AlertSettingsService } from "./alert-settings.service";

@Controller("alerts/settings")
@UseGuards(SessionGuard, PermissionGuard)
export class AlertSettingsController {
  constructor(private readonly settings: AlertSettingsService) {}

  @Get()
  @RequirePermission(PERMISSION_FINISHED_INVENTORY_MANAGE, PERMISSION_INVENTORY_MANAGE, PERMISSION_PRODUCTION_MANAGE)
  view(@Req() request: AuthenticatedRequest) {
    return this.settings.view(this.actor(request));
  }

  @Put("finished-stock")
  @RequirePermission(PERMISSION_FINISHED_INVENTORY_MANAGE)
  updateFinishedStock(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.settings.updateFinishedStock(this.actor(request), parseFinishedStockAlert(body));
  }

  @Put("materials")
  @RequirePermission(PERMISSION_INVENTORY_MANAGE)
  updateMaterials(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.settings.updateMaterials(this.actor(request), parseMaterialAlert(body).minimumGrams);
  }

  @Put("maintenance")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  updateMaintenance(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.settings.updateMaintenance(this.actor(request), parseMaintenanceAlert(body).soonDays);
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
