import { Controller, Get, Req, Res, UseGuards } from "@nestjs/common";
import { apiError } from "../http/api-error";
import type { AuthenticatedRequest } from "../security/authenticated-request";
import { CSRF_COOKIE, appendCookie, type CookieResponse } from "../security/cookies";
import { SessionGuard } from "../security/session.guard";
import { newToken } from "../security/tokens";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get("csrf")
  csrf(@Res({ passthrough: true }) response: CookieResponse): { csrfToken: string } {
    const csrfToken = newToken();
    appendCookie(response, CSRF_COOKIE, csrfToken, false);
    return { csrfToken };
  }

  @Get("me")
  @UseGuards(SessionGuard)
  me(@Req() request: AuthenticatedRequest) {
    if (!request.user) {
      throw apiError("unauthorized", "unauthenticated", "Authentication is required.");
    }
    return this.auth.profile(request.user);
  }
}
