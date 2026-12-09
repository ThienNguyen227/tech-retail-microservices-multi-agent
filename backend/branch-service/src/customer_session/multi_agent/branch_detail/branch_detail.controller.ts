import {
  Controller,
  Get,
  Param,
} from '@nestjs/common';

import { BranchDetailService } from './branch_detail.service';

@Controller('api/v1/customer-session/branch-service/multi-agent/branch-detail')
export class BranchDetailController {
  constructor(
    private readonly branchDetailService: BranchDetailService,
  ) {}

  // 1. (GET) BRANCH DETAIL BY ID
  @Get(':branchId')
  findBranchDetail(
    @Param('branchId') branchId: string,
  ) {
    return this.branchDetailService.findBranchDetail(
      branchId,
    );
  }
}