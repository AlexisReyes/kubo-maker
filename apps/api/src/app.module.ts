import { Module } from "@nestjs/common";
import { AlertSettingsModule } from "./alerts/alert-settings.module";
import { AuditHttpModule } from "./audit/audit-http.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { CatalogModule } from "./catalog/catalog.module";
import { CostsModule } from "./costs/costs.module";
import { CustomersModule } from "./customers/customers.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { ExpensesModule } from "./expenses/expenses.module";
import { FulfillmentModule } from "./fulfillment/fulfillment.module";
import { InventoryModule } from "./inventory/inventory.module";
import { MaintenanceModule } from "./maintenance/maintenance.module";
import { OrdersModule } from "./orders/orders.module";
import { PaymentsModule } from "./payments/payments.module";
import { ProductionModule } from "./production/production.module";
import { QuotesModule } from "./quotes/quotes.module";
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
    QuotesModule,
    OrdersModule,
    PaymentsModule,
    ExpensesModule,
    DashboardModule,
    ProductionModule,
    MaintenanceModule,
    FulfillmentModule,
    AlertSettingsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
