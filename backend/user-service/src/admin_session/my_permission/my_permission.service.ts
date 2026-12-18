import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MyPermissionService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // 1. (GET) MY PERMISSIONS
  async getMyPermissions(userId: string) {
    // 1. Validate user ID
    if (
      typeof userId !== 'string' ||
      !/^[1-9]\d{0,18}$/.test(userId) ||
      BigInt(userId) > 9223372036854775807n
    ) {
      throw new UnauthorizedException(
        'Thông tin tài khoản không hợp lệ.',
      );
    }

    // 2. Get user, roles, permissions and branch
    const user = await this.prisma.users.findUnique({
      where: {
        user_id: BigInt(userId),
      },
      select: {
        user_id: true,
        user_status: true,

        Employee: {
          select: {
            employee_branch_id: true,
            employee_status: true,
          },
        },

        User_Roles: {
          select: {
            role: {
              select: {
                role_name: true,

                Role_Permissions: {
                  select: {
                    permission: {
                      select: {
                        permission_name: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    // 3. Check user
    if (!user) {
      throw new UnauthorizedException(
        'Tài khoản không tồn tại.',
      );
    }

    if (user.user_status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Tài khoản không hoạt động.',
      );
    }

    // 4. Get roles
    const roles = user.User_Roles.map(
      (item) => item.role.role_name,
    );

    // Không cho tài khoản chỉ có role CUSTOMER
    // truy cập phiên quản trị
    if (!roles.some((role) => role !== 'CUSTOMER')) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập hệ thống quản trị.',
      );
    }

    // 5. Check employee status
    if (
      user.Employee &&
      user.Employee.employee_status !== 'ACTIVE'
    ) {
      throw new ForbiddenException(
        'Nhân viên không hoạt động.',
      );
    }

    // 6. Get all permissions
    const permissions = [
      ...new Set(
        user.User_Roles.flatMap((item) =>
          item.role.Role_Permissions.map(
            (rolePermission) =>
              rolePermission.permission.permission_name,
          ),
        ),
      ),
    ].sort();

    // 7. Return response
    return {
      user_id: user.user_id.toString(),
      roles,
      employee_branch_id:
        user.Employee?.employee_branch_id ?? null,
      permissions,
    };
  }
}