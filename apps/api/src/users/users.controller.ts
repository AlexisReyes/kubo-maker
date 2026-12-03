import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { PERMISSION_USERS_MANAGE } from "@kubo-maker/shared";
import { parseActive, parseCreateUser, parseUpdateUser, parseUuid } from "../http/validation";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { PermissionGuard, RequirePermission } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { UsersService } from "./users.service";

@Controller("users")
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermission(PERMISSION_USERS_MANAGE)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.users.create(this.actor(request), parseCreateUser(body));
  }

  @Patch(":id")
  update(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.users.update(this.actor(request), parseUuid(id, "User"), parseUpdateUser(body));
  }

  @Patch(":id/active")
  setActive(@Req() request: AuthenticatedRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.users.setActive(this.actor(request), parseUuid(id, "User"), parseActive(body).active);
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) {
      throw new Error("Authenticated user is missing.");
    }
    return request.user;
  }
}

@Controller("roles")
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermission(PERMISSION_USERS_MANAGE)
export class RolesController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.listRoles();
  }
}
