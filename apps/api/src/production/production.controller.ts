import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { PERMISSION_PRODUCTION_MANAGE, PERMISSION_PRODUCTION_READ } from "@kubo-maker/shared";
import { parseLimit, parseOffset } from "../http/catalog-validation";
import {
  parseActualHours,
  parseAssignPrinter,
  parseCreateProductionOrder,
  parseFinishJob,
  parseJobBucket,
  parseJobNote,
  parseStartJob,
} from "../http/production-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { ProductionService } from "./production.service";

@Controller("production")
@UseGuards(SessionGuard, PermissionGuard)
export class ProductionController {
  constructor(private readonly production: ProductionService) {}

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }

  @Get("eligible-orders")
  @RequirePermission(PERMISSION_PRODUCTION_READ)
  eligibleOrders() {
    return this.production.listEligibleOrders();
  }

  @Get("orders")
  @RequirePermission(PERMISSION_PRODUCTION_READ)
  listOrders(@Query("limit") limit?: string, @Query("offset") offset?: string) {
    return this.production.listOrders(parseLimit(limit, 20), parseOffset(offset));
  }

  @Post("orders")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  createOrder(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.production.createOrder(this.actor(request), parseCreateProductionOrder(body));
  }

  @Get("orders/:id")
  @RequirePermission(PERMISSION_PRODUCTION_READ)
  getOrder(@Param("id") id: string) {
    return this.production.getOrder(parseUuid(id, "Production order"));
  }

  @Post("orders/:id/close")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  closeOrder(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.production.closeOrder(this.actor(request), parseUuid(id, "Production order"));
  }

  @Get("jobs")
  @RequirePermission(PERMISSION_PRODUCTION_READ)
  listJobs(
    @Query("bucket") bucket?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.production.listJobs(parseJobBucket(bucket), parseLimit(limit, 50), parseOffset(offset));
  }

  @Post("jobs/:id/assign")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  assign(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.assignPrinter(this.actor(request), parseUuid(id, "Production job"), parseAssignPrinter(body));
  }

  @Post("jobs/:id/start")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  start(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.start(this.actor(request), parseUuid(id, "Production job"), parseStartJob(body));
  }

  @Post("jobs/:id/pause")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  pause(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.pause(this.actor(request), parseUuid(id, "Production job"), parseJobNote(body));
  }

  @Post("jobs/:id/resume")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  resume(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.resume(this.actor(request), parseUuid(id, "Production job"), parseJobNote(body));
  }

  @Post("jobs/:id/finish")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  finish(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.finish(this.actor(request), parseUuid(id, "Production job"), parseFinishJob(body));
  }

  @Post("jobs/:id/fail")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  fail(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.fail(this.actor(request), parseUuid(id, "Production job"), parseJobNote(body));
  }

  @Post("jobs/:id/cancel")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  cancel(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.cancel(this.actor(request), parseUuid(id, "Production job"), parseJobNote(body));
  }

  @Post("jobs/:id/reprint")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  reprint(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.production.reprint(this.actor(request), parseUuid(id, "Production job"));
  }

  @Patch("jobs/:id/actual-hours")
  @RequirePermission(PERMISSION_PRODUCTION_MANAGE)
  actualHours(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.production.updateActualHours(
      this.actor(request),
      parseUuid(id, "Production job"),
      parseActualHours(body),
    );
  }
}
