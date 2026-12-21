import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';


// ==================== INTERFACES ====================

export interface OrderListParams {
  order_id?: string;
  order_code?: string;
  order_recipient_name?: string;
  order_recipient_phone?: string;
  user_id?: string;
  branch_id?: string;
  limit?: string;
}

export interface OrderDetailParams {
  order_id?: string;
  order_code?: string;
}


// ==================== CONSTANTS ====================

const ADMIN_SESSION_ROLES = [
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
];

const MAX_INT = 2147483647;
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
        'Bạn không có quyền tra cứu đơn hàng.',
      );
    }
  }


  // 2. NORMALIZE TEXT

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


  // 3. PARSE POSITIVE INTEGER

  private parsePositiveInteger(
    value: unknown,
    fieldName: string,
    max = MAX_INT,
  ): number | undefined {
    if (value === undefined) {
      return undefined;
    }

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
        `${fieldName} không hợp lệ hoặc vượt quá ${max}.`,
      );
    }

    return number;
  }


  // ========================================================
  // 1. (GET) ORDER LIST
  // ========================================================

  async getOrderList(
    roles: unknown,
    params: OrderListParams,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. VALIDATE INPUT

    const orderId = this.parsePositiveInteger(
      params.order_id,
      'order_id',
    );

    const orderCode = this.normalizeText(
      params.order_code,
      100,
      'order_code',
    );

    const recipientName = this.normalizeText(
      params.order_recipient_name,
      100,
      'order_recipient_name',
    );

    const recipientPhone = this.normalizeText(
      params.order_recipient_phone,
      20,
      'order_recipient_phone',
    );

    const userId = this.parsePositiveInteger(
      params.user_id,
      'user_id',
    );

    const branchId = this.parsePositiveInteger(
      params.branch_id,
      'branch_id',
    );

    const limit =
      this.parsePositiveInteger(
        params.limit,
        'limit',
        MAX_LIMIT,
      ) ?? DEFAULT_LIMIT;


    // 3. BUILD QUERY CONDITIONS

    const where: Prisma.OrderWhereInput = {};

    if (orderId !== undefined) {
      where.order_id = orderId;
    }

    if (orderCode !== undefined) {
      where.order_code = orderCode;
    }

    if (recipientName !== undefined) {
      where.order_recipient_name = {
        contains: recipientName,
        mode: 'insensitive',
      };
    }

    if (recipientPhone !== undefined) {
      where.order_recipient_phone = recipientPhone;
    }

    if (userId !== undefined) {
      where.order_user_id = userId;
    }

    if (branchId !== undefined) {
      where.order_branch_id = branchId;
    }


    // 4. QUERY ORDERS

    const [total, orders] =
      await this.prisma.$transaction([
        this.prisma.order.count({
          where,
        }),

        this.prisma.order.findMany({
          where,

          select: {
            order_id: true,
            order_code: true,
            order_user_id: true,
            order_branch_id: true,
            order_recipient_name: true,
            order_recipient_phone: true,
            order_total_amount: true,
            order_created_at: true,

            order_processing_status: {
              select: {
                order_processing_status_code: true,
              },
            },

            order_payment_status: {
              select: {
                order_payment_status_code: true,
              },
            },
          },

          orderBy: [
            { order_created_at: 'desc' },
            { order_id: 'desc' },
          ],

          take: limit,
        }),
      ]);


    // 5. RETURN RESPONSE

    return {
      total,

      returned: orders.length,

      limit,

      orders: orders.map((order) => ({
        order_id: order.order_id,
        order_code: order.order_code,
        order_user_id: order.order_user_id,
        order_branch_id: order.order_branch_id,

        order_recipient_name:
          order.order_recipient_name,

        order_recipient_phone:
          order.order_recipient_phone,

        processing_status:
          order.order_processing_status
            .order_processing_status_code,

        payment_status:
          order.order_payment_status
            .order_payment_status_code,

        order_total_amount:
          order.order_total_amount.toString(),

        order_created_at:
          order.order_created_at,
      })),
    };
  }


  // ========================================================
  // 2. (GET) ORDER DETAIL
  // ========================================================

  async getOrderDetail(
    roles: unknown,
    params: OrderDetailParams,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. VALIDATE INPUT

    const orderId = this.parsePositiveInteger(
      params.order_id,
      'order_id',
    );

    const orderCode = this.normalizeText(
      params.order_code,
      100,
      'order_code',
    );

    if (
      (orderId === undefined) ===
      (orderCode === undefined)
    ) {
      throw new BadRequestException(
        'Chỉ được cung cấp order_id hoặc order_code.',
      );
    }


    // 3. BUILD QUERY CONDITIONS

    const where: Prisma.OrderWhereUniqueInput =
      orderId !== undefined
        ? {
            order_id: orderId,
          }
        : {
            order_code: orderCode!,
          };


    // 4. QUERY ORDER DETAIL

    const order = await this.prisma.order.findUnique({
      where,

      select: {
        order_id: true,
        order_code: true,
        order_user_id: true,
        order_branch_id: true,

        order_recipient_name: true,
        order_recipient_phone: true,
        order_address_line: true,
        order_ward: true,
        order_province: true,

        order_subtotal: true,
        order_shipping_fee: true,

        order_coupon_id: true,
        order_coupon_name: true,
        order_coupon_discount_amount: true,

        order_discount_amount: true,
        order_total_amount: true,

        order_created_at: true,
        order_updated_at: true,

        order_processing_status: {
          select: {
            order_processing_status_code: true,
          },
        },

        order_payment_status: {
          select: {
            order_payment_status_code: true,
          },
        },

        order_delivery_method: {
          select: {
            delivery_method_code: true,
          },
        },

        order_payment_method: {
          select: {
            payment_method_code: true,
          },
        },

        order_item: {
          select: {
            order_item_id: true,
            order_item_sku: true,
            order_item_serial_number: true,
            order_item_product_name: true,
            order_item_unit_price: true,
            order_item_quantity: true,
            order_item_subtotal: true,

            order_item_promotion_id: true,
            order_item_promotion_name: true,
            order_item_direct_discount_amount: true,
          },

          orderBy: {
            order_item_id: 'asc',
          },
        },
      },
    });


    // 5. HANDLE NOT FOUND

    if (!order) {
      throw new NotFoundException(
        'Không tìm thấy thông tin đơn hàng.',
      );
    }


    // 6. RETURN RESPONSE

    return {
      order_id: order.order_id,
      order_code: order.order_code,
      order_user_id: order.order_user_id,
      order_branch_id: order.order_branch_id,

      processing_status:
        order.order_processing_status
          .order_processing_status_code,

      payment_status:
        order.order_payment_status
          .order_payment_status_code,

      payment_method:
        order.order_payment_method
          .payment_method_code,

      delivery_method:
        order.order_delivery_method
          .delivery_method_code,

      order_recipient_name:
        order.order_recipient_name,

      order_recipient_phone:
        order.order_recipient_phone,

      order_address_line:
        order.order_address_line,

      order_ward:
        order.order_ward,

      order_province:
        order.order_province,

      order_subtotal:
        order.order_subtotal.toString(),

      order_shipping_fee:
        order.order_shipping_fee.toString(),

      order_coupon_id:
        order.order_coupon_id,

      order_coupon_name:
        order.order_coupon_name,

      order_coupon_discount_amount:
        order.order_coupon_discount_amount
          ?.toString() ?? null,

      order_discount_amount:
        order.order_discount_amount.toString(),

      order_total_amount:
        order.order_total_amount.toString(),

      order_created_at:
        order.order_created_at,

      order_updated_at:
        order.order_updated_at,

      order_item: order.order_item.map((item) => ({
        ...item,

        order_item_unit_price:
          item.order_item_unit_price.toString(),

        order_item_subtotal:
          item.order_item_subtotal.toString(),

        order_item_direct_discount_amount:
          item.order_item_direct_discount_amount
            ?.toString() ?? null,
      })),
    };
  }
}