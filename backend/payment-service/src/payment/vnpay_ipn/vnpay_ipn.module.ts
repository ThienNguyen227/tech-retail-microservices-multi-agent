import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { VnpayIpnController } from './vnpay_ipn.controller';
import { VnpayIpnService } from './vnpay_ipn.service';

@Module({
  imports: [PrismaModule],
  controllers: [VnpayIpnController],
  providers: [VnpayIpnService],
})
export class VnpayIpnModule {}