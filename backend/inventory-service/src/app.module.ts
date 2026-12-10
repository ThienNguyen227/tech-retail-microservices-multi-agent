import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { InventoryModule } from './inventories/inventory.module';
import { RabbitMQModule } from './rabbitmq/rabbitmq.module';
import { RestoreModule } from './inventories/restore/restore.module';
import { StockListModule } from './inventories/stock_list/stock_list.module';

import { InventoryListModule } from './admin_session/inventory_list/inventory_list.module';
import { Warehouse1Module } from './admin_session/warehouse_1/warehouse_1.module';
import { CentralWarehouseModule } from './admin_session/central_warehouse/central_warehouse.module';
import { DashboardAdminModule } from './admin_session/dashboard/dashboard.module';

// MULTI-AGENT
import { MultiAgentCheckStockAvailabilityModule } from './customer_session/multi_agent/check_stock_availability/check_stock_availability.module'; 

@Module({
  imports: [
    PrismaModule, 
    InventoryModule, 
    RabbitMQModule, 
    RestoreModule,
    StockListModule,

    // ADMIN-SESSION
    InventoryListModule,
    Warehouse1Module,
    CentralWarehouseModule,
    DashboardAdminModule,

    // MULTI-AGENT
    MultiAgentCheckStockAvailabilityModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}