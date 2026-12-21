import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';

import { MultiAgentPromotionController } from './promotion.controller';
import { MultiAgentPromotionService } from './promotion.service';

@Module({
  imports: [PrismaModule],

  controllers: [MultiAgentPromotionController],

  providers: [MultiAgentPromotionService],
})
export class MultiAgentPromotionModule {}