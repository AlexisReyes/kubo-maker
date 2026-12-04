import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { PERMISSION_COSTS_CALCULATE, PERMISSION_QUOTES_MANAGE, PERMISSION_QUOTES_READ } from "@kubo-maker/shared";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import { parseLimit, parseOffset } from "../http/catalog-validation";
import {
  parseConvertQuote,
  parseQuoteDraft,
  parseQuoteItem,
  parseQuoteStatusBody,
} from "../http/commerce-validation";
import { parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { QuotesService } from "./quotes.service";

@Controller("quotes")
@UseGuards(SessionGuard, PermissionGuard)
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get()
  @RequirePermission(PERMISSION_QUOTES_READ)
  list(
    @Query("customerId") customerId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    return this.quotes.list({
      customerId: customerId ? parseUuid(customerId, "Customer") : undefined,
      status,
      limit: parseLimit(limit, 20),
      offset: parseOffset(offset),
    });
  }

  @Post("preview-cost")
  @RequirePermission(PERMISSION_COSTS_CALCULATE)
  previewCost(@Body() body: unknown) {
    return this.quotes.previewItemCost(parseQuoteItem(body));
  }

  @Get(":id/pdf")
  @RequirePermission(PERMISSION_QUOTES_READ)
  async pdf(@Param("id") id: string, @Res() response: Response) {
    const file = await this.quotes.pdfPath(parseUuid(id, "Quote"));
    response.setHeader("content-type", "application/pdf");
    response.setHeader("content-disposition", `attachment; filename="${file.filename}"`);
    createReadStream(file.absolutePath).pipe(response);
  }

  @Get(":id")
  @RequirePermission(PERMISSION_QUOTES_READ)
  get(@Param("id") id: string) {
    return this.quotes.get(parseUuid(id, "Quote"));
  }

  @Post()
  @RequirePermission(PERMISSION_QUOTES_MANAGE)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.quotes.create(this.actor(request), parseQuoteDraft(body));
  }

  @Put(":id")
  @RequirePermission(PERMISSION_QUOTES_MANAGE)
  replace(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.quotes.replaceDraft(this.actor(request), parseUuid(id, "Quote"), parseQuoteDraft(body));
  }

  @Post(":id/status")
  @RequirePermission(PERMISSION_QUOTES_MANAGE)
  transition(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.quotes.transition(this.actor(request), parseUuid(id, "Quote"), parseQuoteStatusBody(body).status);
  }

  @Post(":id/convert")
  @RequirePermission(PERMISSION_QUOTES_MANAGE)
  convert(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.quotes.convert(this.actor(request), parseUuid(id, "Quote"), parseConvertQuote(body));
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new Error("Authenticated user is missing.");
    return request.user;
  }
}
