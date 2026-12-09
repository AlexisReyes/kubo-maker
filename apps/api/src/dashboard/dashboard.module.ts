import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { FulfillmentModule } from "../fulfillment/fulfillment.module";
import { MaintenanceModule } from "../maintenance/maintenance.module";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";

@Module({
  imports: [AuthModule, MaintenanceModule, FulfillmentModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
