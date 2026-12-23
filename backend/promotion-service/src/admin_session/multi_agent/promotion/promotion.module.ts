import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';

import { MultiAgentAdminPromotionController } from './promotion.controller';
import { MultiAgentAdminPromotionService } from './promotion.service';

@Module({
  imports: [PrismaModule],

  controllers: [MultiAgentAdminPromotionController],

  providers: [MultiAgentAdminPromotionService],
})
export class MultiAgentAdminPromotionModule {}