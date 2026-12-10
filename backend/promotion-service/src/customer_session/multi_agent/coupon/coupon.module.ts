import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';

import { MultiAgentCouponController } from './coupon.controller';
import { MultiAgentCouponService } from './coupon.service';

@Module({
  imports: [PrismaModule],

  controllers: [MultiAgentCouponController],

  providers: [MultiAgentCouponService],
})
export class MultiAgentCouponModule {}