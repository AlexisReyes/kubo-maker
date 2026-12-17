import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { parseDashboardDays } from "../http/dashboard-validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { SessionGuard } from "../security/session.guard";
import { DashboardService } from "./dashboard.service";

@Controller("dashboard")
@UseGuards(SessionGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(@Req() request: AuthenticatedRequest, @Query("days") days?: string | string[]) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return this.dashboard.get(request.user, parseDashboardDays(days));
  }
}
