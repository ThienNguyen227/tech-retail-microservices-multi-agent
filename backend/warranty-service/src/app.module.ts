import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { RabbitMQModule } from './rabbitmq/rabbitmq.module';
import { GetWarrantyModule } from './customer_session/get_warranty/get_warranty.module';
import { WarrantyListModule } from './admin_sesion/warranty_list/warranty_list.module';
import { CreateWarrantyRequestModule } from './admin_sesion/create_warranty_request/create_warranty_request.module';
import { UpdateWarrantyRequestModule } from './admin_sesion/update_warranty_request/update_warranty_request.module';
import { SearchWarrantyModule } from './ai_session/search_warranty/search_warranty.module';

// MULTI-AGENT
import { WarrantyInformationMultiAgentModule } from './customer_session/multi_agent/warranty_information/warranty_information.module';
import { AdminMultiAgentModule } from './admin_sesion/multi_agent/multi_agent.module';
@Module({
  imports: [
    PrismaModule, 
    RabbitMQModule,

    // CUSTOMER - SESSION
    GetWarrantyModule,

    // ADMIN - SESSION
    WarrantyListModule,
    CreateWarrantyRequestModule,
    UpdateWarrantyRequestModule,

    // AI-SESSION
    SearchWarrantyModule,

    // MULTI-AGENT
    WarrantyInformationMultiAgentModule,
    AdminMultiAgentModule,
  ],
})
export class AppModule {}