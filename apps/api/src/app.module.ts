import { Module } from "@nestjs/common";
import { AuditHttpModule } from "./audit/audit-http.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { UsersModule } from "./users/users.module";

@Module({
  imports: [PrismaModule, AuditModule, AuthModule, UsersModule, AuditHttpModule],
  controllers: [HealthController],
})
export class AppModule {}
