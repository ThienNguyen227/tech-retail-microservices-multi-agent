import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import {
  WarehouseService as WarehouseCommonService,
  WarehouseConfig,
} from '../warehouse_common/warehouse.service';

// ======================================================
// 1. WAREHOUSE BUSINESS SERVICE
// ======================================================

class ConfiguredWarehouseService extends WarehouseCommonService {
  constructor(
    prisma: PrismaService,
    warehouseConfig: WarehouseConfig,
  ) {
    super(prisma, warehouseConfig);
  }

  async canRead(accessToken: string): Promise<boolean> {
    try {
      await this.checkPermission(
        accessToken,
        'warehouse:read',
      );

      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) {
        return false;
      }

      throw error;
    }
  }
}

// ======================================================
// 2. WAREHOUSE SERVICE
// ======================================================

@Injectable()
export class WarehouseService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ======================================================
  // 1. CREATE WAREHOUSE SERVICE INSTANCE
  // ======================================================

  private createWarehouseService(inventory: {
    inventory_id: number;
    inventory_branch_id: number;
  }): ConfiguredWarehouseService {
    return new ConfiguredWarehouseService(this.prisma, {
      inventoryId: inventory.inventory_id,
      branchId: inventory.inventory_branch_id,
      warehouseName: `Kho ${inventory.inventory_id}`,
    });
  }

  // ======================================================
  // 2. GET WAREHOUSE BY ID
  // ======================================================

  async getWarehouse(inventoryId: number) {
    if (
      !Number.isSafeInteger(inventoryId) ||
      inventoryId <= 0
    ) {
      throw new BadRequestException('ID kho không hợp lệ.');
    }

    const inventory = await this.prisma.inventory.findUnique({
      where: {
        inventory_id: inventoryId,
      },

      select: {
        inventory_id: true,
        inventory_branch_id: true,
      },
    });

    if (!inventory) {
      throw new NotFoundException('Không tìm thấy kho.');
    }

    return this.createWarehouseService(inventory);
  }

  // ======================================================
  // 3. GET ACCESSIBLE WAREHOUSES
  // ======================================================

  // async getWarehouses(accessToken: string) {
  //   const inventories = await this.prisma.inventory.findMany({
  //     select: {
  //       inventory_id: true,
  //       inventory_branch_id: true,
  //     },

  //     orderBy: {
  //       inventory_id: 'asc',
  //     },
  //   });

  //   const results = await Promise.all(
  //     inventories.map(async (inventory) => {
  //       const warehouse =
  //         this.createWarehouseService(inventory);

  //       const allowed = await warehouse.canRead(accessToken);

  //       return {
  //         allowed,
  //         inventory,
  //       };
  //     }),
  //   );

  //   const data = results
  //     .filter((item) => item.allowed)
  //     .map(({ inventory }) => ({
  //       inventory_id: inventory.inventory_id,
  //       inventory_branch_id: inventory.inventory_branch_id,
  //       warehouse_name: `Kho ${inventory.inventory_id}`,
  //     }));

  //   return {
  //     success: true,
  //     message: 'Lấy danh sách kho thành công.',
  //     total: data.length,
  //     data,
  //   };
  // }
  async getWarehouses(accessToken: string) {
    const inventories = await this.prisma.inventory.findMany({
      select: {
        inventory_id: true,
        inventory_branch_id: true,
      },

      orderBy: {
        inventory_id: 'asc',
      },
    });

    // Kiểm tra người dùng có quyền đọc ít nhất một kho
    const results = await Promise.all(
      inventories.map(async (inventory) => {
        const warehouse = this.createWarehouseService(inventory);

        return warehouse.canRead(accessToken);
      }),
    );

    const allowed = results.some((result) => result === true);

    if (!allowed) {
      throw new ForbiddenException(
        'Bạn không có quyền xem danh sách kho.',
      );
    }

    // Trả về danh sách tất cả kho
    const data = inventories.map((inventory) => ({
      inventory_id: inventory.inventory_id,
      inventory_branch_id: inventory.inventory_branch_id,
      warehouse_name: `Kho ${inventory.inventory_id}`,
    }));

    return {
      success: true,
      message: 'Lấy danh sách kho thành công.',
      total: data.length,
      data,
    };
  }
}
