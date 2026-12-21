import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { OutboxModule } from './outbox/outbox.module';

import { PrismaModule } from './prisma/prisma.module';

import { CreatePaymentModule } from './payment/create_payment/create_payment.module';
import { MomoIpnModule } from './payment/momo_ipn/momo_ipn.module';
import { VnpayIpnModule } from './payment/vnpay_ipn/vnpay_ipn.module';
import { TransactionExpirationModule } from './payment/transaction_expiration/transaction_expiration.module';
import { RabbitMQModule } from './rabbitmq/rabbitmq.module';
import { GetTransactionStatusModule } from './payment/get_transaction_status/get_transaction_status.module';

// ADMIN-SESSION
import { PaymentListAdminModule } from './admin_session/payment_list/payment_list.module';
import { PaymentMethodAdminModule } from './admin_session/payment_method/payment_method.module';
import { AdminMultiAgentModule } from './admin_session/multi_agent/multi_agent.module';

@Module({
  imports: [
    // Cron Job
    ScheduleModule.forRoot(),

    // Prisma
    PrismaModule,

    // RabbitMQ
    RabbitMQModule,

    // Worker
    OutboxModule,

    // Payment
    CreatePaymentModule,
    MomoIpnModule,
    VnpayIpnModule,
    TransactionExpirationModule,
    GetTransactionStatusModule,

    // ADMIN SESSION
    PaymentListAdminModule,
    PaymentMethodAdminModule,
    AdminMultiAgentModule,
  ],

  controllers: [],

  providers: [],
})
export class AppModule {}

