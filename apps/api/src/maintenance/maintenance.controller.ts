import { Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_PRODUCTION_MANAGE, PERMISSION_PRODUCTION_READ } from "@kubo-maker/shared";
import { parseLimit, parseOffset } from "../http/catalog-validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { MaintenanceService } from "./maintenance.service";

@Controller("maintenance")
@UseGuards(SessionGuard, PermissionGuard)
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  @Get()
  @RequirePermission(PERMISSION_PRODUCTION_READ)
  list(
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.maintenance.list({
      status,
      limit: parseLimit(limit, 20),
      offset: parseOffset(offset),
    });
  }

  @Post(":scheduleId/complete")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  complete(@Req() request: AuthenticatedRequest, @Param("scheduleId") scheduleId: string) {
    return this.maintenance.complete(this.actor(request), scheduleId);
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
