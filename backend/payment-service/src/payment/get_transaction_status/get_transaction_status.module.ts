import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { GetTransactionStatusController } from './get_transaction_status.controller';
import { GetTransactionStatusService } from './get_transaction_status.service';

@Module({
  imports: [PrismaModule],
  controllers: [GetTransactionStatusController],
  providers: [GetTransactionStatusService],
})
export class GetTransactionStatusModule {}