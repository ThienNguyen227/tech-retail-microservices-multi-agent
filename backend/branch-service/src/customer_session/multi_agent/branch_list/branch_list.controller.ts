import { Controller, Get } from '@nestjs/common';

import { BranchListService } from './branch_list.service';

@Controller('api/v1/customer-session/branch-service/multi-agent/branch-list')
export class BranchListController {
  constructor(
    private readonly branchListService: BranchListService,
  ) {}

  // 1. (GET) BRANCH LIST
  @Get()
  findBranchList() {
    return this.branchListService.findBranchList();
  }
}