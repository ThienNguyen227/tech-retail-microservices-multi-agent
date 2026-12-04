
import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { PaymentListController } from './payment_list.controller';
import { PaymentListService } from './payment_list.service';

@Module({
  imports: [PrismaModule],

  controllers: [
    PaymentListController,
  ],

  providers: [
    PaymentListService,
  ],

  exports: [
    PaymentListService,
  ],
})
export class PaymentListAdminModule {}
