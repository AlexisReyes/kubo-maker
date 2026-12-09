import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_PAYMENTS_MANAGE, PERMISSION_PAYMENTS_READ } from "@kubo-maker/shared";
import { parseCreateExpense, parseExpenseListQuery } from "../http/expense-validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { ExpensesService } from "./expenses.service";

@Controller("expenses")
@UseGuards(SessionGuard, PermissionGuard)
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @RequirePermission(PERMISSION_PAYMENTS_READ)
  list(@Query("from") from?: string, @Query("to") to?: string, @Query("limit") limit?: string) {
    return this.expenses.list(parseExpenseListQuery({ from, to, limit }));
  }

  @Post()
  @RequirePermission(PERMISSION_PAYMENTS_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.expenses.create(this.actor(request), parseCreateExpense(body));
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
