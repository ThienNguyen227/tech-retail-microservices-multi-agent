import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { MyPermissionController } from './my_permission.controller';
import { MyPermissionService } from './my_permission.service';

@Module({
  imports: [PrismaModule],
  controllers: [MyPermissionController],
  providers: [MyPermissionService],
  exports: [MyPermissionService],
})
export class MyPermissionModule {}