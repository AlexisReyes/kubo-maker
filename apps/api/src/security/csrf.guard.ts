import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { apiError } from "../http/api-error";
import { CSRF_COOKIE, allowedOrigins, csrfMatches, headerValue, parseCookies } from "./cookies";

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      method: string;
      headers: { cookie?: string; origin?: string | string[]; "x-csrf-token"?: string | string[] };
    }>();
    if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") {
      return true;
    }

    const cookies = parseCookies(request.headers.cookie);
    const token = headerValue(request.headers["x-csrf-token"]);
    if (!csrfMatches(token, cookies[CSRF_COOKIE])) {
      throw apiError("forbidden", "csrf", "CSRF token is missing or invalid.");
    }

    const origin = headerValue(request.headers.origin);
    if (origin && !allowedOrigins().includes(origin)) {
      throw apiError("forbidden", "origin", "Origin is not allowed.");
    }
    return true;
  }
}
