import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';


// ==================== INTERFACES ====================

interface SearchCustomerParams {
  search?: string;
  limit?: string;
}

interface CustomerDetailParams {
  customer_id?: string;
  customer_code?: string;
  customer_user_id?: string;
}


// ==================== CONSTANTS ====================

const MAX_BIGINT = BigInt('9223372036854775807');

const ADMIN_SESSION_ROLES = [
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
];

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

  // 1. VALIDATE ROLES

  private validateRoles(roles: unknown): void {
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

    const hasAccess = ADMIN_SESSION_ROLES.some(
      (role) => roles.includes(role),
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        'Bạn không có quyền sử dụng API này.',
      );
    }
  }


  // 2. VALIDATE BIGINT ID

  private isValidId(value: unknown): value is string {
    return (
      typeof value === 'string' &&
      /^[1-9]\d{0,18}$/.test(value) &&
      BigInt(value) <= MAX_BIGINT
    );
  }


  // 3. NORMALIZE TEXT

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


  // 4. PARSE LIMIT

  private parseLimit(value: unknown): number {
    if (value === undefined) {
      return DEFAULT_LIMIT;
    }

    if (
      typeof value !== 'string' ||
      !/^[1-9]\d*$/.test(value)
    ) {
      throw new BadRequestException(
        'Limit phải là số nguyên dương.',
      );
    }

    const limit = Number(value);

    if (
      !Number.isSafeInteger(limit) ||
      limit > MAX_LIMIT
    ) {
      throw new BadRequestException(
        `Limit không được vượt quá ${MAX_LIMIT}.`,
      );
    }

    return limit;
  }


  // ========================================================
  // 1. (GET) SEARCH CUSTOMER
  // ========================================================

  async searchCustomer(
    roles: unknown,
    params: SearchCustomerParams,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. NORMALIZE SEARCH PARAMETERS

    const search = this.normalizeText(
      params.search,
      100,
      'search',
    );

    if (!search) {
      throw new BadRequestException(
        'Vui lòng cung cấp tên hoặc mã khách hàng.',
      );
    }


    // 3. VALIDATE LIMIT

    const limit = this.parseLimit(params.limit);


    // 4. BUILD SEARCH CONDITIONS

    const where: Prisma.CustomerWhereInput = {
      OR: [
        {
          customer_code: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          customer_full_name: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ],
    };


    // 5. QUERY CUSTOMERS

    const [total, customers] =
      await this.prisma.$transaction([
        this.prisma.customer.count({
          where,
        }),

        this.prisma.customer.findMany({
          where,

          select: {
            customer_id: true,
            customer_user_id: true,
            customer_code: true,
            customer_full_name: true,
            customer_gender: true,
            customer_status: true,
          },

          orderBy: {
            customer_id: 'asc',
          },

          take: limit,
        }),
      ]);


    // 6. RETURN RESPONSE

    return {
      total,

      returned: customers.length,

      limit,

      customers: customers.map((customer) => ({
        ...customer,

        customer_id:
          customer.customer_id.toString(),

        customer_user_id:
          customer.customer_user_id.toString(),
      })),
    };
  }


  // ========================================================
  // 2. (GET) CUSTOMER DETAIL
  // ========================================================

  async getCustomerDetail(
    roles: unknown,
    params: CustomerDetailParams,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. NORMALIZE PARAMETERS

    const customerId = this.normalizeText(
      params.customer_id,
      19,
      'customer_id',
    );

    const customerCode = this.normalizeText(
      params.customer_code,
      50,
      'customer_code',
    );

    const customerUserId = this.normalizeText(
      params.customer_user_id,
      19,
      'customer_user_id',
    );


    // 3. VALIDATE SEARCH PARAMETERS

    const providedParams = [
      customerId,
      customerCode,
      customerUserId,
    ].filter((value) => value !== undefined);

    if (providedParams.length !== 1) {
      throw new BadRequestException(
        'Chỉ được cung cấp một trong ba tham số: customer_id, customer_code hoặc customer_user_id.',
      );
    }


    // 4. BUILD QUERY CONDITIONS

    const where: Prisma.CustomerWhereUniqueInput =
      customerId
        ? {
            customer_id: this.parseCustomerId(
              customerId,
              'customer_id',
            ),
          }
        : customerUserId
          ? {
              customer_user_id: this.parseCustomerId(
                customerUserId,
                'customer_user_id',
              ),
            }
          : {
              customer_code: customerCode!,
            };


    // 5. QUERY CUSTOMER DETAIL AND ADDRESSES

    const customer =
      await this.prisma.customer.findUnique({
        where,

        select: {
          customer_id: true,
          customer_user_id: true,
          customer_code: true,
          customer_full_name: true,
          customer_date_of_birth: true,
          customer_gender: true,
          customer_status: true,
          customer_created_at: true,
          customer_updated_at: true,

          addresses: {
            select: {
              customer_address_id: true,
              customer_address_line: true,
              customer_address_ward: true,
              customer_address_province: true,
              customer_address_default: true,
              customer_address_created_at: true,
              customer_address_updated_at: true,
            },

            orderBy: [
              {
                customer_address_default: 'desc',
              },
              {
                customer_address_id: 'asc',
              },
            ],
          },
        },
      });


    // 6. HANDLE NOT FOUND

    if (!customer) {
      throw new NotFoundException(
        'Không tìm thấy thông tin khách hàng.',
      );
    }


    // 7. RETURN RESPONSE

    return {
      ...customer,

      customer_id:
        customer.customer_id.toString(),

      customer_user_id:
        customer.customer_user_id.toString(),

      addresses: customer.addresses.map((address) => ({
        ...address,

        customer_address_id:
          address.customer_address_id.toString(),
      })),
    };
  }


  // ========================================================
  // PARSE CUSTOMER ID
  // ========================================================

  private parseCustomerId(
    value: string,
    fieldName: string,
  ): bigint {
    if (!this.isValidId(value)) {
      throw new BadRequestException(
        `${fieldName} không hợp lệ.`,
      );
    }

    return BigInt(value);
  }
}