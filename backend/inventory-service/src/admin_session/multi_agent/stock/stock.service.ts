import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import axios from 'axios';

import { PrismaService } from '../../../prisma/prisma.service';


// ==================== TYPES ====================
interface MyPermissionResponse {
  user_id: string;
  roles: string[];
  employee_branch_id: number | null;
  permissions: string[];
}


@Injectable()
export class MultiAgentAdminStockService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ==================== 1. RESOLVE BRANCH SCOPE ====================
  private async resolveBranchScope(
    accessToken: string,
    requestedBranchId?: number,
  ): Promise<number | undefined> {

    // 1. VALIDATE USER SERVICE URL
    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.replace(/\/+$/, '');

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ User Service.',
      );
    }

    // 2. GET MY PERMISSIONS
    let user: MyPermissionResponse;

    try {
      const response = await axios.get<MyPermissionResponse>(
        `${userServiceUrl}/api/v1/admin-session/user-service/my-permissions`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          timeout: 10000,
        },
      );

      user = response.data;

    } catch (error) {
      if (axios.isAxiosError(error)) {
        const statusCode = error.response?.status;

        if (statusCode === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (statusCode === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền tra cứu tồn kho.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ User Service.',
      );
    }

    // 3. VALIDATE PERMISSION RESPONSE
    if (
      !user ||
      !Array.isArray(user.roles) ||
      !user.roles.every((role) => typeof role === 'string')
    ) {
      throw new ServiceUnavailableException(
        'Thông tin phân quyền không hợp lệ.',
      );
    }

    // 4. ADMIN: READ ALL BRANCHES
    if (user.roles.includes('ADMIN')) {
      return requestedBranchId;
    }

    // 5. MANAGER AND EMPLOYEE: READ ASSIGNED BRANCH
    if (
      user.roles.includes('MANAGER') ||
      user.roles.includes('EMPLOYEE')
    ) {
      const assignedBranchId = user.employee_branch_id;

      // VALIDATE ASSIGNED BRANCH
      if (
        typeof assignedBranchId !== 'number' ||
        !Number.isInteger(assignedBranchId) ||
        assignedBranchId <= 0 ||
        assignedBranchId > 2147483647
      ) {
        throw new ForbiddenException(
          'Bạn chưa được phân công chi nhánh hợp lệ.',
        );
      }

      // PREVENT CROSS-BRANCH ACCESS
      if (
        requestedBranchId !== undefined &&
        requestedBranchId !== assignedBranchId
      ) {
        throw new ForbiddenException(
          'Bạn không có quyền tra cứu tồn kho của chi nhánh khác.',
        );
      }

      return assignedBranchId;
    }

    // 6. OTHER ROLES
    throw new ForbiddenException(
      'Bạn không có quyền tra cứu tồn kho.',
    );
  }


  // ==================== 2. CHECK STOCK AVAILABILITY ====================
  async checkStockAvailability(
    accessToken: string,
    sku: string,
    requestedBranchId?: number,
  ) {

    // 1. RESOLVE BRANCH SCOPE
    const branchId = await this.resolveBranchScope(
      accessToken,
      requestedBranchId,
    );

    // 2. FIND SKU
    const inventorySku = await this.prisma.inventorySku.findUnique({
      where: {
        inventory_sku_code: sku,
      },

      select: {
        inventory_sku_id: true,
        inventory_sku_code: true,
      },
    });

    if (!inventorySku) {
      throw new NotFoundException(
        'Không tìm thấy SKU sản phẩm trong hệ thống kho.',
      );
    }

    // 3. GET INVENTORIES AND STOCKS
    const inventories = await this.prisma.inventory.findMany({
      where:
        branchId !== undefined
          ? {
              inventory_branch_id: branchId,
            }
          : {},

      select: {
        inventory_id: true,
        inventory_branch_id: true,

        stocks: {
          where: {
            inventory_sku_id: inventorySku.inventory_sku_id,
          },

          select: {
            inventory_stock_quantity: true,
          },
        },
      },

      orderBy: {
        inventory_branch_id: 'asc',
      },
    });

    // 4. VALIDATE INVENTORIES
    if (inventories.length === 0) {
      throw new NotFoundException(
        'Không tìm thấy kho trong phạm vi tra cứu.',
      );
    }

    // 5. MAP STOCK INFORMATION
    const stocks = inventories.map((inventory) => ({
      inventory_id: inventory.inventory_id,

      branch_id: inventory.inventory_branch_id,

      quantity:
        inventory.stocks[0]?.inventory_stock_quantity ?? 0,
    }));

    // 6. CALCULATE TOTAL QUANTITY
    const totalQuantity = stocks.reduce(
      (total, stock) => total + stock.quantity,
      0,
    );

    // 7. RETURN RESULT
    return {
      sku: inventorySku.inventory_sku_code,

      total_quantity: totalQuantity,

      stocks,
    };
  }
}