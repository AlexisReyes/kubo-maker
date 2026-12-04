import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { PERMISSION_AUDIT_READ } from "@kubo-maker/shared";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { parseAuditListQuery } from "./audit-query";
import { AuditService } from "./audit.service";

@Controller("audit-logs")
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermission(PERMISSION_AUDIT_READ)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(
    @Query("action") action?: string,
    @Query("entityType") entityType?: string,
    @Query("date") date?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.audit.list(parseAuditListQuery({ action, entityType, date, limit, offset }));
  }
}
