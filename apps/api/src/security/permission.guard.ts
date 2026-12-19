import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasPermission } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";
import type { AuthenticatedRequest } from "./authenticated-request";

export const REQUIRED_PERMISSION = "requiredPermission";

export const RequirePermission = (...permissions: string[]) => SetMetadata(REQUIRED_PERMISSION, permissions);

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRED_PERMISSION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user || !required.some((permission) => hasPermission(user.permissions, permission))) {
      throw apiError("forbidden", "forbidden", "You do not have permission to perform this action.");
    }
    return true;
  }
}
