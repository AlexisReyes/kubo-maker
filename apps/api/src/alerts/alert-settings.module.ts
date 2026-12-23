import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { AlertSettingsController } from "./alert-settings.controller";
import { AlertSettingsService } from "./alert-settings.service";

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [AlertSettingsController],
  providers: [AlertSettingsService],
})
export class AlertSettingsModule {}
