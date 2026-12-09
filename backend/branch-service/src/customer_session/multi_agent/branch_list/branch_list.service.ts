import { Injectable } from '@nestjs/common';

import { BranchStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class BranchListService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================================
  // GET BRANCH LIST
  // ========================================================

  async findBranchList() {
    // 1. FIND ACTIVE BRANCHES WITH ADDRESS

    const branches = await this.prisma.branch.findMany({
      where: {
        branch_status: BranchStatus.ACTIVE,

        address: {
          isNot: null,
        },
      },

      select: {
        branch_id: true,
        branch_name: true,

        address: {
          select: {
            branch_address_address_line: true,
            branch_address_ward: true,
            branch_address_province: true,
          },
        },
      },

      orderBy: {
        branch_id: 'asc',
      },
    });

    // 2. FORMAT BRANCH LIST

    const data = branches.flatMap((branch) => {
      if (!branch.address) {
        return [];
      }

      return [
        {
          branchId: branch.branch_id.toString(),

          branchName: branch.branch_name,

          addressLine:
            branch.address.branch_address_address_line,

          ward:
            branch.address.branch_address_ward,

          province:
            branch.address.branch_address_province,
        },
      ];
    });

    // 3. RETURN BRANCH LIST

    return {
      success: true,
      total: data.length,
      data,
    };
  }
}