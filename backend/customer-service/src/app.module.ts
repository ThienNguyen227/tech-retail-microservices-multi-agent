import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { RabbitMQModule } from './rabbitmq/rabbitmq.module';

// CUSTOMER - SESSION
import { CustomerInformationModule } from './customer-session/customer_information/customer_information.module';
import { CustomerAddressModule } from './customer-session/customer_address/customer_address.module';
import { CreateCustomerModule } from './customer-session/create_customer/create_customer.module';

// AI SESSION
import { SearchCustomerModule } from './ai_session/search_customer/search_customer.module';

// ADMIN SESSION
import { CustomerListModule } from './admin_session/customer_list/customer_list.module';
import { DashboardAdminModule } from './admin_session/dashboard/dashboard.module';

// MULTI-AGENT SESSION
import { CustomerInformationMultiAgent } from './customer-session/multi_agent/customer_information/customer_information.module';
import { CustomerAddressMultiAgent } from './customer-session/multi_agent/customer_address/customer_address.module';
import { AdminMultiAgentModule } from './admin_session/multi_agent/multi_agent.module';

@Module({
  imports: [
    //
    PrismaModule,
    RabbitMQModule,

    // ADMIN SESION
    CustomerListModule,
    DashboardAdminModule,

    // AI SESSION
    SearchCustomerModule,

    // CUSTOMER - SESSION
    CustomerInformationModule,
    CustomerAddressModule,
    CreateCustomerModule,

    // MULTI-AGENT SESSION
    CustomerInformationMultiAgent,
    CustomerAddressMultiAgent,
    AdminMultiAgentModule,
  ],
})
export class AppModule {}