import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { CsrfGuard } from "../security/csrf.guard";
import { PermissionGuard } from "../security/permission.guard";
import { SessionGuard } from "../security/session.guard";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionGuard,
    PermissionGuard,
    CsrfGuard,
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
  ],
  exports: [AuthService, SessionGuard, PermissionGuard],
})
export class AuthModule {}
