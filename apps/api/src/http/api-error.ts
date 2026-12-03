import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  type HttpException,
} from "@nestjs/common";

type ApiStatus = "bad_request" | "unauthorized" | "forbidden" | "conflict" | "not_found";

export function apiError(status: ApiStatus, code: string, message: string): HttpException {
  const body = { code, message };
  switch (status) {
    case "bad_request":
      return new BadRequestException(body);
    case "unauthorized":
      return new UnauthorizedException(body);
    case "forbidden":
      return new ForbiddenException(body);
    case "conflict":
      return new ConflictException(body);
    case "not_found":
      return new NotFoundException(body);
  }
}
