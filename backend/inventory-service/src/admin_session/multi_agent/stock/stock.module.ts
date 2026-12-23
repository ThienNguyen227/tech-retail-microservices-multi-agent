import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';

import { MultiAgentAdminStockController } from './stock.controller';
import { MultiAgentAdminStockService } from './stock.service';

@Module({
  imports: [PrismaModule],

  controllers: [MultiAgentAdminStockController],

  providers: [MultiAgentAdminStockService],
})
export class MultiAgentAdminStockModule {}