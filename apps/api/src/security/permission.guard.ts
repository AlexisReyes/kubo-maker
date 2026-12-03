import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasPermission } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";
import type { AuthenticatedRequest } from "./authenticated-request";

export const REQUIRED_PERMISSION = "requiredPermission";

export const RequirePermission = (permission: string) => SetMetadata(REQUIRED_PERMISSION, permission);

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permission = this.reflector.getAllAndOverride<string | undefined>(REQUIRED_PERMISSION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!permission) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || !hasPermission(request.user.permissions, permission)) {
      throw apiError("forbidden", "forbidden", "You do not have permission to perform this action.");
    }
    return true;
  }
}
