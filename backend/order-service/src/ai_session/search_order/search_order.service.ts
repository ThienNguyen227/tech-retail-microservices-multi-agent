import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

// ============================================================
// INTERFACES
// ============================================================

interface OrderSearchParams {
  orderId?: string | string[];
  orderCode?: string | string[];
  orderUserId?: string | string[];
  orderRecipientPhone?: string | string[];
  limit?: string;
}

// ============================================================
// CONSTANTS
// ============================================================

const MAX_SEARCH_VALUES = 100;
const MAX_INT = 2147483647;

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 10;

@Injectable()
export class SearchOrderService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================================
  // NORMALIZE SEARCH VALUES
  // ========================================================

  private normalizeValues(
    values: unknown,
    fieldName: string,
  ): string[] {
    if (values === undefined) {
      return [];
    }

    const list = Array.isArray(values)
      ? values
      : [values];

    if (
      list.some(
        (value) =>
          typeof value !== 'string' ||
          !value.trim(),
      )
    ) {
      throw new BadRequestException(
        `${fieldName} phải là chuỗi không rỗng`,
      );
    }

    const normalized = (list as string[]).map(
      (value) => value.trim(),
    );

    // Loại bỏ giá trị trùng lặp
    return [...new Set(normalized)];
  }

  // ========================================================
  // VALIDATE POSITIVE INTEGER
  // ========================================================

  private isValidPositiveInt(
    value: unknown,
  ): value is string {
    return (
      typeof value === 'string' &&
      /^[1-9]\d{0,9}$/.test(value) &&
      Number(value) <= MAX_INT
    );
  }

  // ========================================================
  // PARSE POSITIVE INTEGER
  // ========================================================

  private parsePositiveInt(
    value: unknown,
    fieldName: string,
  ): number {
    if (!this.isValidPositiveInt(value)) {
      throw new BadRequestException(
        `${fieldName} phải là số nguyên dương hợp lệ`,
      );
    }

    return Number(value);
  }

  // ========================================================
  // 1. (GET) SEARCH ORDERS
  // ========================================================

  async searchOrder(
    currentUserId: string | undefined,
    roles: unknown,
    params: OrderSearchParams,
  ) {
    // ======================================================
    // 1. VALIDATE AUTHENTICATED USER ID
    // ======================================================

    if (!this.isValidPositiveInt(currentUserId)) {
      throw new UnauthorizedException(
        'Không xác định được tài khoản đăng nhập',
      );
    }

    const authenticatedUserId = Number(currentUserId);

    // ======================================================
    // 2. VALIDATE ROLES FROM JWT
    // ======================================================

    if (
      !Array.isArray(roles) ||
      roles.some((role) => typeof role !== 'string')
    ) {
      throw new ForbiddenException(
        'Không xác định được quyền của tài khoản',
      );
    }

    // Role 1: CUSTOMER
    const isCustomer = roles.includes('CUSTOMER');

    // Role 2: ADMIN
    const isAdmin = roles.includes('ADMIN');

    // Role 3: MANAGER
    const isManager = roles.includes('MANAGER');

    // Role 4: EMPLOYEE
    const isEmployee = roles.includes('EMPLOYEE');

    const canSearchAll =
      isAdmin ||
      isManager ||
      isEmployee;

    // ======================================================
    // 3. CHECK AUTHORIZATION
    // ======================================================

    if (!isCustomer && !canSearchAll) {
      throw new ForbiddenException(
        'Bạn không có quyền truy vấn thông tin đơn hàng',
      );
    }

    // CUSTOMER chỉ được truy vấn đơn hàng của chính mình.
    // Nếu có CUSTOMER cùng Role khác,
    // vẫn ưu tiên giới hạn quyền CUSTOMER.

    const isSelfOnly = isCustomer;

    // ======================================================
    // 4. NORMALIZE SEARCH PARAMETERS
    // ======================================================

    const orderIds = this.normalizeValues(
      params.orderId,
      'Order ID',
    );

    const orderCodes = this.normalizeValues(
      params.orderCode,
      'Mã đơn hàng',
    );

    const orderUserIds = this.normalizeValues(
      params.orderUserId,
      'User ID',
    );

    const orderRecipientPhones = this.normalizeValues(
      params.orderRecipientPhone,
      'Số điện thoại người nhận',
    );

    // ======================================================
    // 5. VALIDATE SEARCH PARAMETERS
    // ======================================================

    const totalSearchValues =
      orderIds.length +
      orderCodes.length +
      orderUserIds.length +
      orderRecipientPhones.length;

    // Giới hạn tổng số định danh tìm kiếm
    if (totalSearchValues > MAX_SEARCH_VALUES) {
      throw new BadRequestException(
        'Tối đa 100 giá trị tìm kiếm mỗi lần',
      );
    }

    // Kiểm tra độ dài mã đơn hàng
    if (
      orderCodes.some((code) => code.length > 256)
    ) {
      throw new BadRequestException(
        'Mã đơn hàng không được vượt quá 256 ký tự',
      );
    }

    // Kiểm tra độ dài số điện thoại
    if (
      orderRecipientPhones.some(
        (phone) => phone.length > 32,
      )
    ) {
      throw new BadRequestException(
        'Số điện thoại người nhận không được vượt quá 32 ký tự',
      );
    }

    // ADMIN, MANAGER, EMPLOYEE phải cung cấp
    // ít nhất một định danh tìm kiếm.

    if (!isSelfOnly && totalSearchValues === 0) {
      throw new BadRequestException(
        'Vui lòng cung cấp orderId, orderCode, ' +
        'orderUserId hoặc orderRecipientPhone',
      );
    }

    // ======================================================
    // 6. VALIDATE LIMIT
    // ======================================================

    const limit =
      params.limit === undefined
        ? DEFAULT_LIMIT
        : this.parsePositiveInt(params.limit, 'Limit');

    if (limit > MAX_LIMIT) {
      throw new BadRequestException(
        'Tối đa 10 đơn hàng mỗi lần truy vấn',
      );
    }

    // ======================================================
    // 7. BUILD SEARCH CONDITIONS
    // ======================================================

    const conditions: Prisma.OrderWhereInput[] = [];

    // SEARCH BY ORDER ID
    if (orderIds.length > 0) {
      conditions.push({
        order_id: {
          in: orderIds.map((id) =>
            this.parsePositiveInt(id, 'Order ID'),
          ),
        },
      });
    }

    // SEARCH BY ORDER CODE
    if (orderCodes.length > 0) {
      conditions.push({
        order_code: {
          in: orderCodes,
        },
      });
    }

    // SEARCH BY ORDER USER ID
    if (orderUserIds.length > 0) {
      conditions.push({
        order_user_id: {
          in: orderUserIds.map((id) =>
            this.parsePositiveInt(id, 'User ID'),
          ),
        },
      });
    }

    // SEARCH BY ORDER RECIPIENT PHONE
    if (orderRecipientPhones.length > 0) {
      conditions.push({
        order_recipient_phone: {
          in: orderRecipientPhones,
        },
      });
    }

    // ======================================================
    // 8. APPLY AUTHORIZATION
    // ======================================================

    const where: Prisma.OrderWhereInput = {
      // CUSTOMER chỉ được truy vấn đơn hàng
      // thuộc tài khoản đang đăng nhập.

      ...(isSelfOnly
        ? {
            order_user_id: authenticatedUserId,
          }
        : {}),

      // Batch Search theo các định danh.

      ...(conditions.length > 0
        ? {
            OR: conditions,
          }
        : {}),
    };

    // ======================================================
    // 9. QUERY ORDERS
    // ======================================================

    const [total, orders] =
      await this.prisma.$transaction([
        // COUNT TOTAL MATCHING ORDERS
        this.prisma.order.count({
          where,
        }),

        // GET LATEST ORDERS
        this.prisma.order.findMany({
          where,

          include: {
            // Trạng thái xử lý đơn hàng
            order_processing_status: true,

            // Trạng thái thanh toán
            order_payment_status: true,

            // Phương thức giao hàng
            order_delivery_method: true,

            // Phương thức thanh toán
            order_payment_method: true,

            // Chi tiết sản phẩm trong đơn hàng
            order_item: {
              orderBy: {
                order_item_id: 'asc',
              },
            },
          },

          // Sắp xếp đơn hàng mới nhất trước
          orderBy: [
            {
              order_created_at: 'desc',
            },
            {
              order_id: 'desc',
            },
          ],

          // Tối đa 10 đơn hàng
          take: limit,
        }),
      ]);

    // ======================================================
    // 10. RETURN RESULT
    // ======================================================

    return {
      total,
      limit,
      returned: orders.length,
      data: orders,
    };
  }
}