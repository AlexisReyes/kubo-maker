import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DeliveriesController } from "./deliveries.controller";
import { DeliveriesService } from "./deliveries.service";
import { FinishedInventoryController } from "./finished-inventory.controller";
import { FinishedInventoryService } from "./finished-inventory.service";

@Module({
  imports: [AuthModule],
  controllers: [FinishedInventoryController, DeliveriesController],
  providers: [FinishedInventoryService, DeliveriesService],
  exports: [FinishedInventoryService],
})
export class FulfillmentModule {}
