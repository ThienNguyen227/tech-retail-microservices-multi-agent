import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { InventoryModule } from './inventories/inventory.module';
import { RabbitMQModule } from './rabbitmq/rabbitmq.module';
import { RestoreModule } from './inventories/restore/restore.module';
import { StockListModule } from './inventories/stock_list/stock_list.module';

import { InventoryListModule } from './admin_session/inventory_list/inventory_list.module';
import { DashboardAdminModule } from './admin_session/dashboard/dashboard.module';
import { WarehouseModule } from './admin_session/warehouse/warehouse.module';
import { ReportModule } from './admin_session/report/report.module';

// MULTI-AGENT
import { MultiAgentCheckStockAvailabilityModule } from './customer_session/multi_agent/check_stock_availability/check_stock_availability.module'; 
import { MultiAgentAdminStockModule } from './admin_session/multi_agent/stock/stock.module';

@Module({
  imports: [
    PrismaModule, 
    InventoryModule, 
    RabbitMQModule, 
    RestoreModule,
    StockListModule,

    // ADMIN-SESSION
    InventoryListModule,
    DashboardAdminModule,
    WarehouseModule,
    ReportModule,

    // MULTI-AGENT
    MultiAgentCheckStockAvailabilityModule,
    MultiAgentAdminStockModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}