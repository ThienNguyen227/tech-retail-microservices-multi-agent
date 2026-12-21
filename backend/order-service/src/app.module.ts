import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { RabbitMQModule } from './rabbitmq/rabbitmq.module';
import { PrismaModule } from './prisma/prisma.module';

import { OutboxModule } from './outbox/outbox.module';

import { GetOrderListModule } from './customer_session/get_order_list/get_order_list.module';
import { GetOrderModule } from './orders/get_order/get_order.module';
import { UpdateOrderStatusModule } from './orders/update_order_status/update_order_status.module';
import { CreateOrderModule } from './customer_session/create_order/create_order.module';
import { CancelOrderModule } from './customer_session/cancel_order/cancel_order.module';

// ADMIN-SESSION
import { OrderListModule } from './admin_session/order_list/order_list.module';
import { OrderProcessingStatusModule } from './admin_session/order_processing_status/order_processing_status.module';
import { DashboardAdminModule } from './admin_session/dashboard/dashboard.module';
import { ReportModule } from './admin_session/report/report.module';
// AI-SESSION
import { CalculateFinalPriceModule } from './ai_session/calculate_final_price/calculate_final_price.module';
import { SearchOrderModule } from './ai_session/search_order/search_order.module';

// MULTI-AGENT
import { MultiAgentCreateOrderModule } from './customer_session/multi_agent/create_order/create_order.module';
import { MultiAgentCancelOrderModule } from './customer_session/multi_agent/cancel_order/cancel_order.module';
import { MultiAgentOrderInformationModule } from './customer_session/multi_agent/order_information/order_information.module';
import { AdminMultiAgentModule } from './admin_session/multi_agent/multi_agent.module';

@Module({
  imports: [
    // Scheduler
    ScheduleModule.forRoot(),

    // Prisma
    PrismaModule,

    // RabbitMQ
    RabbitMQModule,

    // Outbox
    OutboxModule,

    // Order
    GetOrderListModule,
    GetOrderModule,
    UpdateOrderStatusModule,
    CreateOrderModule,
    CancelOrderModule,

    // ADMIN-SESSION
    OrderListModule,
    OrderProcessingStatusModule,
    DashboardAdminModule,
    ReportModule,

    // AI-SESSION
    CalculateFinalPriceModule,
    SearchOrderModule,

    // MULTI-AGENT
    MultiAgentCreateOrderModule,
    MultiAgentCancelOrderModule,
    MultiAgentOrderInformationModule,
    AdminMultiAgentModule,

  ],

  controllers: [],

  providers: [],
})
export class AppModule {}