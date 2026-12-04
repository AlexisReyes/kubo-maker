import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CostsModule } from "../costs/costs.module";
import { ProductionController } from "./production.controller";
import { ProductionService } from "./production.service";
import { QualityController } from "./quality.controller";

@Module({
  imports: [AuthModule, CostsModule],
  controllers: [ProductionController, QualityController],
  providers: [ProductionService],
  exports: [ProductionService],
})
export class ProductionModule {}
