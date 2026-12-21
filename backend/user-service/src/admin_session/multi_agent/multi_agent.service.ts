import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

// ==================== INTERFACES ====================

interface SearchUserParams {
  phones?: string | string[];
  emails?: string | string[];
}

interface EmployeeListParams {
  search?: string;
  branch_id?: string;
  limit?: string;
}

interface EmployeeDetailParams {
  employeeId?: string;
  employee_code?: string;
}


// ==================== CONSTANTS ====================

const MAX_BIGINT = BigInt('9223372036854775807');

const ADMIN_SESSION_ROLES = [
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
];

const MAX_SEARCH_VALUES = 100;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;


// ==================== SERVICE ====================

@Injectable()
export class AdminMultiAgentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================================
  // COMMON HELPERS
  // ========================================================

  // 1. VALIDATE BIGINT ID

  private isValidId(value: unknown): value is string {
    return (
      typeof value === 'string' &&
      /^[1-9]\d{0,18}$/.test(value) &&
      BigInt(value) <= MAX_BIGINT
    );
  }


  // 2. VALIDATE AUTHENTICATED USER ID

  private parseAuthenticatedUserId(
    userId: unknown,
  ): bigint {
    if (!this.isValidId(userId)) {
      throw new UnauthorizedException(
        'Không xác định được tài khoản đang đăng nhập.',
      );
    }

    return BigInt(userId);
  }


  // 3. VALIDATE ROLES FROM JWT

  private validateRoles(roles: unknown): string[] {
    if (
      !Array.isArray(roles) ||
      roles.some(
        (role) => typeof role !== 'string',
      )
    ) {
      throw new ForbiddenException(
        'Không xác định được quyền của tài khoản.',
      );
    }

    return roles;
  }


  // 4. NORMALIZE SEARCH VALUES

  private normalizeValues(
    values: unknown,
    maxLength: number,
    lowercase = false,
  ): string[] {
    if (values === undefined) {
      return [];
    }

    const list = Array.isArray(values)
      ? values
      : [values];

    if (
      list.length > MAX_SEARCH_VALUES ||
      list.some(
        (value) =>
          typeof value !== 'string' ||
          !value.trim() ||
          value.trim().length > maxLength,
      )
    ) {
      throw new BadRequestException(
        'Tham số tìm kiếm không hợp lệ.',
      );
    }

    const normalized = (list as string[]).map(
      (value) =>
        lowercase
          ? value.trim().toLowerCase()
          : value.trim(),
    );

    return [...new Set(normalized)];
  }


  // 5. NORMALIZE TEXT

  private normalizeText(
    value: unknown,
    maxLength: number,
    fieldName: string,
  ): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.trim().length > maxLength
    ) {
      throw new BadRequestException(
        `${fieldName} không hợp lệ.`,
      );
    }

    return value.trim();
  }


  // 6. PARSE POSITIVE INTEGER

  private parsePositiveInteger(
    value: unknown,
    fieldName: string,
    max: number,
  ): number {
    if (
      typeof value !== 'string' ||
      !/^[1-9]\d*$/.test(value)
    ) {
      throw new BadRequestException(
        `${fieldName} phải là số nguyên dương.`,
      );
    }

    const number = Number(value);

    if (
      !Number.isSafeInteger(number) ||
      number > max
    ) {
      throw new BadRequestException(
        `${fieldName} không được vượt quá ${max}.`,
      );
    }

    return number;
  }


  // ========================================================
  // EMPLOYEE ACCESS SCOPE
  // ========================================================

  private async getEmployeeBranchScope(
    userId: string | undefined,
    roles: unknown,
  ): Promise<number | undefined> {
    const currentUserId =
      this.parseAuthenticatedUserId(userId);

    const userRoles = this.validateRoles(roles);

    // ADMIN được truy vấn toàn bộ nhân viên.
    if (userRoles.includes('ADMIN')) {
      return undefined;
    }

    // Chỉ MANAGER được truy vấn nhân viên theo chi nhánh.
    if (!userRoles.includes('MANAGER')) {
      throw new ForbiddenException(
        'Bạn không có quyền truy vấn thông tin nhân viên.',
      );
    }

    // Lấy chi nhánh đang làm việc của MANAGER.
    const manager = await this.prisma.employees.findUnique({
      where: {
        employee_user_id: currentUserId,
      },

      select: {
        employee_branch_id: true,
        employee_status: true,
      },
    });

    if (
      !manager ||
      manager.employee_status !== 'ACTIVE'
    ) {
      throw new ForbiddenException(
        'Thông tin quản lý không hợp lệ hoặc không còn hoạt động.',
      );
    }

    if (manager.employee_branch_id === null) {
      throw new ForbiddenException(
        'Quản lý chưa được phân công chi nhánh.',
      );
    }

    return manager.employee_branch_id;
  }


  // ========================================================
  // 1. (GET) ACCOUNT INFORMATION
  // ========================================================

  async getAccountInformation(
    userId: string | undefined,
    roles: unknown,
  ) {
    // 1. VALIDATE AUTHENTICATION

    const currentUserId =
      this.parseAuthenticatedUserId(userId);

    const userRoles = this.validateRoles(roles);


    // 2. CHECK ADMIN SESSION ROLES FROM JWT

    const hasAccess = ADMIN_SESSION_ROLES.some(
      (role) => userRoles.includes(role),
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        'Bạn không có quyền sử dụng API này.',
      );
    }


    // 3. QUERY ACCOUNT INFORMATION AND ROLES

    const user = await this.prisma.users.findUnique({
      where: {
        user_id: currentUserId,
      },

      select: {
        user_id: true,
        user_name: true,
        user_email: true,
        user_phone: true,
        user_type: true,
        user_status: true,
        user_created_at: true,
        user_updated_at: true,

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
    });


    // 4. VALIDATE ACCOUNT

    if (!user) {
      throw new UnauthorizedException(
        'Tài khoản không tồn tại.',
      );
    }

    if (user.user_status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Tài khoản không còn hoạt động.',
      );
    }


    // 5. EXTRACT ROLES FROM DATABASE

    const { User_Roles, ...account } = user;

    const accountRoles = User_Roles.map(
      (item) => item.role.role_name,
    );


    // 6. RETURN RESPONSE

    return {
      ...account,

      user_id: account.user_id.toString(),

      roles: accountRoles,
    };
  }


  // ========================================================
  // 2. (GET) SEARCH USER
  // ========================================================

  async searchUser(
    roles: unknown,
    params: SearchUserParams,
  ) {
    // 1. CHECK ADMIN ROLE FROM JWT

    const userRoles = this.validateRoles(roles);

    if (!userRoles.includes('ADMIN')) {
      throw new ForbiddenException(
        'Bạn không có quyền tra cứu tài khoản khác.',
      );
    }


    // 2. NORMALIZE SEARCH PARAMETERS

    const phones = this.normalizeValues(
      params.phones,
      20,
    );

    const emails = this.normalizeValues(
      params.emails,
      255,
      true,
    );

    if (
      phones.length + emails.length >
      MAX_SEARCH_VALUES
    ) {
      throw new BadRequestException(
        'Tối đa 100 giá trị tìm kiếm mỗi lần.',
      );
    }

    if (
      phones.length === 0 &&
      emails.length === 0
    ) {
      throw new BadRequestException(
        'Vui lòng cung cấp số điện thoại hoặc email.',
      );
    }


    // 3. BUILD SEARCH CONDITIONS

    const conditions: Prisma.UsersWhereInput[] = [];

    if (phones.length > 0) {
      conditions.push({
        user_phone: {
          in: phones,
        },
      });
    }

    if (emails.length > 0) {
      conditions.push({
        user_email: {
          in: emails,
          mode: 'insensitive',
        },
      });
    }


    // 4. QUERY USERS AND ROLES

    const users = await this.prisma.users.findMany({
      where: {
        OR: conditions,
      },

      select: {
        user_id: true,
        user_name: true,
        user_phone: true,
        user_email: true,
        user_type: true,
        user_status: true,
        user_created_at: true,
        user_updated_at: true,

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

      orderBy: {
        user_id: 'asc',
      },
    });


    // 5. RETURN RESPONSE

    return {
      total: users.length,

      users: users.map(({ User_Roles, ...user }) => ({
        ...user,

        user_id: user.user_id.toString(),

        roles: User_Roles.map(
          (item) => item.role.role_name,
        ),
      })),
    };
  }


  // ========================================================
  // 3. (GET) EMPLOYEE LIST
  // ========================================================

  async getEmployeeList(
    userId: string | undefined,
    roles: unknown,
    params: EmployeeListParams,
  ) {
    // 1. CHECK ROLE AND BRANCH SCOPE

    const branchScope =
      await this.getEmployeeBranchScope(
        userId,
        roles,
      );


    // 2. VALIDATE SEARCH

    const search = this.normalizeText(
      params.search,
      100,
      'search',
    );


    // 3. VALIDATE BRANCH ID

    const branchId =
      params.branch_id === undefined
        ? undefined
        : this.parsePositiveInteger(
            params.branch_id,
            'branch_id',
            2147483647,
          );


    // 4. VALIDATE LIMIT

    const limit =
      params.limit === undefined
        ? DEFAULT_LIMIT
        : this.parsePositiveInteger(
            params.limit,
            'limit',
            MAX_LIMIT,
          );


    // 5. CHECK MANAGER BRANCH PERMISSION

    if (
      branchScope !== undefined &&
      branchId !== undefined &&
      branchId !== branchScope
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền truy vấn nhân viên tại chi nhánh này.',
      );
    }


    // 6. BUILD QUERY CONDITIONS

    const where: Prisma.EmployeesWhereInput = {};

    // MANAGER luôn bị giới hạn theo chi nhánh của mình.
    if (branchScope !== undefined) {
      where.employee_branch_id = branchScope;
    }

    // ADMIN có thể lọc theo chi nhánh tùy chọn.
    else if (branchId !== undefined) {
      where.employee_branch_id = branchId;
    }

    // Tìm kiếm theo mã hoặc họ tên nhân viên.
    if (search) {
      where.OR = [
        {
          employee_code: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          employee_full_name: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }


    // 7. QUERY EMPLOYEES

    const [total, employees] =
      await this.prisma.$transaction([
        this.prisma.employees.count({
          where,
        }),

        this.prisma.employees.findMany({
          where,

          select: {
            employee_id: true,
            employee_code: true,
            employee_full_name: true,
            employee_gender: true,
            employee_status: true,
            employee_branch_id: true,
            user: {
              select: {
                User_Roles: {
                  select: {
                    role: {
                      select: { role_name: true },
                    },
                  },
                },
              },
            },
          },

          orderBy: {
            employee_id: 'asc',
          },

          take: limit,
        }),
      ]);


    // 8. RETURN RESPONSE

    return {
      total,

      returned: employees.length,

      limit,

      employees: employees.map(({ user, ...employee }) => ({
        ...employee,

        employee_id: employee.employee_id.toString(),

        roles: user.User_Roles.map((item) => item.role.role_name),
      })),
    };
  }


  // ========================================================
  // 4. (GET) EMPLOYEE DETAIL
  // ========================================================

  async getEmployeeDetail(
    userId: string | undefined,
    roles: unknown,
    params: EmployeeDetailParams,
  ) {
    // 1. CHECK ROLE AND BRANCH SCOPE

    const branchScope =
      await this.getEmployeeBranchScope(
        userId,
        roles,
      );


    // 2. NORMALIZE PARAMETERS

    const employeeId = this.normalizeText(
      params.employeeId,
      19,
      'employeeId',
    );

    const employeeCode = this.normalizeText(
      params.employee_code,
      20,
      'employee_code',
    );


    // 3. VALIDATE SEARCH PARAMETERS

    if (!employeeId && !employeeCode) {
      throw new BadRequestException(
        'Vui lòng cung cấp employeeId hoặc employee_code.',
      );
    }

    if (employeeId && employeeCode) {
      throw new BadRequestException(
        'Chỉ được cung cấp employeeId hoặc employee_code.',
      );
    }


    // 4. BUILD QUERY CONDITIONS

    const where: Prisma.EmployeesWhereInput = {};

    if (employeeId) {
      if (!this.isValidId(employeeId)) {
        throw new BadRequestException(
          'Employee ID không hợp lệ.',
        );
      }

      where.employee_id = BigInt(employeeId);
    }

    if (employeeCode) {
      where.employee_code = employeeCode;
    }

    // MANAGER chỉ được truy vấn nhân viên cùng chi nhánh.
    if (branchScope !== undefined) {
      where.employee_branch_id = branchScope;
    }


    // 5. QUERY EMPLOYEE DETAIL

    const employee =
      await this.prisma.employees.findFirst({
        where,

        select: {
          employee_id: true,
          employee_code: true,
          employee_full_name: true,
          employee_gender: true,
          employee_date_of_birth: true,
          employee_address: true,
          employee_status: true,
          employee_branch_id: true,
          employee_user_id: true,
          employee_created_at: true,
          employee_updated_at: true,
          user: {
            select: {
              User_Roles: {
                select: {
                  role: {
                    select: { role_name: true },
                  },
                },
              },
            },
          },
        },
      });


    // 6. HANDLE NOT FOUND

    if (!employee) {
      throw new NotFoundException(
        'Không tìm thấy nhân viên trong phạm vi được phép truy vấn.',
      );
    }


    // 7. RETURN RESPONSE

    const { user, ...employeeData } = employee;

    return {
      ...employeeData,

      employee_id:
        employeeData.employee_id.toString(),

      employee_user_id:
        employeeData.employee_user_id.toString(),

      roles: user.User_Roles.map((item) => item.role.role_name),
    };
  }
}