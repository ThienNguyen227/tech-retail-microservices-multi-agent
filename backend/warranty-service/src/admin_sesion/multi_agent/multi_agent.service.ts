import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';


// ==================== CONSTANTS ====================

const ADMIN_SESSION_ROLES = [
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
];


// ==================== SERVICE ====================

@Injectable()
export class AdminMultiAgentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}


  // ========================================================
  // VALIDATE ROLES
  // ========================================================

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
        'Bạn không có quyền tra cứu bảo hành.',
      );
    }
  }


  // ========================================================
  // 1. (GET) WARRANTY DETAIL
  // ========================================================

  async getWarrantyDetail(
    roles: unknown,
    warrantyCode: string,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. VALIDATE INPUT

    if (
      typeof warrantyCode !== 'string' ||
      !warrantyCode.trim() ||
      warrantyCode.trim().length > 50
    ) {
      throw new BadRequestException(
        'Mã phiếu bảo hành không hợp lệ.',
      );
    }

    warrantyCode = warrantyCode.trim();


    // 3. QUERY WARRANTY DETAIL

    const warranty = await this.prisma.warranty.findUnique({
      where: {
        warranty_code: warrantyCode,
      },

      select: {
        warranty_id: true,
        warranty_code: true,

        user_id: true,
        order_id: true,
        order_code: true,
        order_item_id: true,

        warranty_product_name: true,
        warranty_sku: true,
        warranty_serial_number: true,

        warranty_start_date: true,
        warranty_end_date: true,
        warranty_duration_months: true,

        warranty_created_at: true,
        warranty_updated_at: true,

        status: {
          select: {
            warranty_status_code: true,
          },
        },

        requests: {
          select: {
            warranty_request_id: true,
            warranty_request_code: true,
            warranty_request_description: true,

            warranty_request_received_at: true,
            warranty_request_completed_at: true,
            warranty_request_created_at: true,
            warranty_request_updated_at: true,

            type: {
              select: {
                warranty_request_type_code: true,
              },
            },

            status: {
              select: {
                warranty_request_status_code: true,
              },
            },
          },

          orderBy: [
            {
              warranty_request_created_at: 'desc',
            },
            {
              warranty_request_id: 'desc',
            },
          ],
        },
      },
    });


    // 4. HANDLE NOT FOUND

    if (!warranty) {
      throw new NotFoundException(
        'Không tìm thấy phiếu bảo hành.',
      );
    }


    // 5. RETURN RESPONSE

    return {
      warranty_id:
        warranty.warranty_id,

      warranty_code:
        warranty.warranty_code,

      user_id:
        warranty.user_id,

      order_id:
        warranty.order_id,

      order_code:
        warranty.order_code,

      order_item_id:
        warranty.order_item_id,

      warranty_product_name:
        warranty.warranty_product_name,

      warranty_sku:
        warranty.warranty_sku,

      warranty_serial_number:
        warranty.warranty_serial_number,

      warranty_start_date:
        warranty.warranty_start_date
          .toISOString()
          .slice(0, 10),

      warranty_end_date:
        warranty.warranty_end_date
          .toISOString()
          .slice(0, 10),

      warranty_duration_months:
        warranty.warranty_duration_months,

      warranty_status:
        warranty.status.warranty_status_code,

      warranty_created_at:
        warranty.warranty_created_at,

      warranty_updated_at:
        warranty.warranty_updated_at,

      requests: warranty.requests.map(
        ({ type, status, ...request }) => ({
          ...request,

          request_type:
            type.warranty_request_type_code,

          request_status:
            status.warranty_request_status_code,
        }),
      ),
    };
  }
}