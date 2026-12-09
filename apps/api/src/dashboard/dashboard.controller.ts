import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { SessionGuard } from "../security/session.guard";
import { DashboardService } from "./dashboard.service";

@Controller("dashboard")
@UseGuards(SessionGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(@Req() request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return this.dashboard.get(request.user);
  }
}
