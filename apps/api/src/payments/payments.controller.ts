import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_PAYMENTS_MANAGE } from "@kubo-maker/shared";
import { parseCreatePayment } from "../http/commerce-validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { PaymentsService } from "./payments.service";

@Controller("payments")
@UseGuards(SessionGuard, PermissionGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @RequirePermission(PERMISSION_PAYMENTS_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.payments.create(this.actor(request), parseCreatePayment(body));
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
