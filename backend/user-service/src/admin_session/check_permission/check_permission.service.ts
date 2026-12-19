import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CheckPermissionService {
  constructor(private readonly prisma: PrismaService) {}

  async checkPermission(
    userId: string,
    permissionName: string,
    branchId?: number,
  ): Promise<{ allowed: boolean }> {

    // 1. VALIDATE BRANCH ID
    if (
      branchId !== undefined &&
      (!Number.isSafeInteger(branchId) || branchId <= 0)
    ) {
      throw new BadRequestException(
        'Branch ID không hợp lệ.',
      );
    }

    try {
      const parsedUserId = BigInt(userId);

      // 2. CHECK PERMISSION
      const permissions =
        await this.prisma.role_Permissions.findMany({
          where: {
            role: {
              User_Roles: {
                some: {
                  user_id: parsedUserId,
                },
              },
            },
            permission: {
              permission_name: permissionName,
            },
          },
          select: {
            role: {
              select: {
                role_name: true,
              },
            },
          },
        });

      // 3. USER DOES NOT HAVE PERMISSION
      if (permissions.length === 0) {
        return {
          allowed: false,
        };
      }

      // 4. CHECK GLOBAL PERMISSION
      if (branchId === undefined) {
        return {
          allowed: true,
        };
      }

      // 5. ADMIN HAS ACCESS TO ALL BRANCHES
      const isAdmin = permissions.some(
        (item) => item.role.role_name === 'ADMIN',
      );

      if (isAdmin) {
        return {
          allowed: true,
        };
      }

      // 6. CHECK EMPLOYEE BRANCH
      const employee =
        await this.prisma.employees.findUnique({
          where: {
            employee_user_id: parsedUserId,
          },
          select: {
            employee_branch_id: true,
            employee_status: true,
          },
        });

      // 7. RETURN RESULT
      return {
        allowed:
          employee !== null &&
          employee.employee_status === 'ACTIVE' &&
          employee.employee_branch_id === branchId,
      };

    } catch {
      throw new InternalServerErrorException(
        'Không thể kiểm tra quyền truy cập.',
      );
    }
  }
}