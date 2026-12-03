import { Module } from "@nestjs/common";
import { AuditHttpModule } from "./audit/audit-http.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { CatalogModule } from "./catalog/catalog.module";
import { CostsModule } from "./costs/costs.module";
import { CustomersModule } from "./customers/customers.module";
import { InventoryModule } from "./inventory/inventory.module";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { StorageModule } from "./storage/storage.module";
import { UsersModule } from "./users/users.module";

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    AuditModule,
    AuthModule,
    UsersModule,
    AuditHttpModule,
    CatalogModule,
    CustomersModule,
    CostsModule,
    InventoryModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
