import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';
import { OrderInformationController } from './order_information.controller';
import { OrderInformationService } from './order_information.service';

@Module({
  imports: [PrismaModule],
  controllers: [OrderInformationController],
  providers: [OrderInformationService],
})
export class MultiAgentOrderInformationModule {}