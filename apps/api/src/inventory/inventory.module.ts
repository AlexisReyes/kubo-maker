import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CostsModule } from "../costs/costs.module";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";
import { MaterialsController } from "./materials.controller";
import { MaterialsService } from "./materials.service";

@Module({
  imports: [AuthModule, CostsModule],
  controllers: [MaterialsController, InventoryController],
  providers: [MaterialsService, InventoryService],
})
export class InventoryModule {}
