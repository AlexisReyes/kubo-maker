import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_PRODUCTION_MANAGE } from "@kubo-maker/shared";
import { parseQualityCheck } from "../http/production-validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { ProductionService } from "./production.service";

@Controller("quality")
@UseGuards(SessionGuard, PermissionGuard)
export class QualityController {
  constructor(private readonly production: ProductionService) {}

  @Post("checks")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return this.production.recordQuality(request.user, parseQualityCheck(body));
  }
}
