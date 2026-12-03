import { Controller, Get, UseGuards } from "@nestjs/common";
import { PERMISSION_AUDIT_READ } from "@kubo-maker/shared";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { AuditService } from "./audit.service";

@Controller("audit-logs")
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermission(PERMISSION_AUDIT_READ)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list() {
    return this.audit.list();
  }
}
