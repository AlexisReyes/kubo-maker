import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import type { AuthenticatedRequest } from "./authenticated-request";

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = await this.auth.authenticate(request.headers.cookie);
    return true;
  }
}
