import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class BranchEmployeeService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // 1. (GET) BRANCH EMPLOYEE LIST FOR ROLE: MANAGER
  async getBranchEmployeeList(userId: string) {
    try {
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

      // 2. Get current user and employee information
      const user = await this.prisma.users.findUnique({
        where: {
          user_id: BigInt(userId),
        },

        select: {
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

      // 3. Check user status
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

      // 4. Check role MANAGER
      const isManager = user.User_Roles.some(
        (item) => item.role.role_name === 'MANAGER',
      );

      if (!isManager) {
        throw new ForbiddenException(
          'Chức năng này chỉ dành cho quản lý chi nhánh.',
        );
      }

      // 5. Check permission
      const hasPermission = user.User_Roles.some(
        (item) =>
          item.role.Role_Permissions.some(
            (rolePermission) =>
              rolePermission.permission.permission_name ===
              'branch-employee-list:read',
          ),
      );

      if (!hasPermission) {
        throw new ForbiddenException(
          'Bạn không có quyền xem danh sách nhân viên chi nhánh.',
        );
      }

      // 6. Check employee status
      if (
        !user.Employee ||
        user.Employee.employee_status !== 'ACTIVE'
      ) {
        throw new ForbiddenException(
          'Thông tin nhân viên không hợp lệ hoặc không hoạt động.',
        );
      }

      // 7. Get manager branch ID
      const branchId = user.Employee.employee_branch_id;

      if (branchId === null || branchId <= 0) {
        throw new ForbiddenException(
          'Bạn chưa được phân công quản lý chi nhánh.',
        );
      }

      // 8. Get employees belonging to the same branch
      const employees = await this.prisma.employees.findMany({
        where: {
          employee_branch_id: branchId,
        },

        select: {
          employee_id: true,
          employee_code: true,
          employee_full_name: true,
          employee_gender: true,
          employee_status: true,
          employee_branch_id: true,
          employee_created_at: true,

          user: {
            select: {
              user_id: true,
              user_name: true,
              user_email: true,
              user_phone: true,
              user_status: true,

              User_Roles: {
                select: {
                  role: {
                    select: {
                      role_name: true,
                    },
                  },
                },
              },
            },
          },
        },

        orderBy: {
          employee_created_at: 'desc',
        },
      });

      // 9. Return response
      return {
        employee_branch_id: branchId,

        data: employees.map((employee) => ({
          employee_id: employee.employee_id.toString(),
          employee_code: employee.employee_code,
          employee_full_name: employee.employee_full_name,
          employee_gender: employee.employee_gender,
          employee_status: employee.employee_status,
          employee_branch_id: employee.employee_branch_id,
          employee_created_at: employee.employee_created_at,

          user: {
            user_id: employee.user.user_id.toString(),
            user_name: employee.user.user_name,
            user_email: employee.user.user_email,
            user_phone: employee.user.user_phone,
            user_status: employee.user.user_status,

            roles: employee.user.User_Roles.map(
              (item) => item.role.role_name,
            ),
          },
        })),
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Không thể lấy danh sách nhân viên chi nhánh.',
      );
    }
  }
}