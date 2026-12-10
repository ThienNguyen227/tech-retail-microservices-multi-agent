import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

import { PrismaService } from '../../../prisma/prisma.service';

interface CheckStockItem {
  sku: string;
  quantity: number;
}

@Injectable()
export class CheckStockAvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async checkStockAvailability(
    branchId: number,
    items: CheckStockItem[],
  ) {
    // ========================================
    // 1. VALIDATE BRANCH ID
    // ========================================

    if (
      !Number.isSafeInteger(branchId) ||
      branchId <= 0 ||
      branchId > 2147483647
    ) {
      throw new BadRequestException(
        'ID chi nhánh không hợp lệ.',
      );
    }

    if (
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 100
    ) {
      throw new BadRequestException(
        'Danh sách sản phẩm không hợp lệ.',
      );
    }

    // ========================================
    // 2. GỘP CÁC SKU TRÙNG NHAU
    // ========================================

    const groupedItems = new Map<string, number>();

    for (const item of items) {
      if (!item || typeof item.sku !== 'string') {
        throw new BadRequestException(
          'SKU không hợp lệ.',
        );
      }

      const sku = item.sku.trim();

      if (!sku || sku.length > 200) {
        throw new BadRequestException(
          'SKU không hợp lệ.',
        );
      }

      if (
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 2147483647
      ) {
        throw new BadRequestException(
          `Số lượng của SKU ${sku} không hợp lệ.`,
        );
      }

      const totalQuantity =
        (groupedItems.get(sku) ?? 0) + item.quantity;

      if (totalQuantity > 2147483647) {
        throw new BadRequestException(
          `Tổng số lượng của SKU ${sku} vượt giới hạn.`,
        );
      }

      groupedItems.set(sku, totalQuantity);
    }

    const requestedItems = Array.from(
      groupedItems,
      ([sku, quantity]) => ({
        sku,
        quantity,
      }),
    );

    const skuCodes = requestedItems.map(
      (item) => item.sku,
    );

    // ========================================
    // 3. READ-ONLY TRANSACTION
    // ========================================

    return this.prisma.$transaction(
      async (tx) => {
        // ========================================
        // 4. TÌM KHO THEO CHI NHÁNH
        // ========================================

        const inventory = await tx.inventory.findUnique({
          where: {
            inventory_branch_id: branchId,
          },
          select: {
            inventory_id: true,
            inventory_branch_id: true,
          },
        });

        if (!inventory) {
          throw new NotFoundException(
            `Không tìm thấy kho của chi nhánh ${branchId}.`,
          );
        }

        // ========================================
        // 5. LẤY TRẠNG THÁI AVAILABLE
        // ========================================

        const availableStatus =
          await tx.inventorySkuSerialStatus.findUnique({
            where: {
              inventory_sku_serial_status_code: 'AVAILABLE',
            },
            select: {
              inventory_sku_serial_status_id: true,
            },
          });

        if (!availableStatus) {
          throw new InternalServerErrorException(
            'Không tìm thấy trạng thái AVAILABLE.',
          );
        }

        // ========================================
        // 6. TÌM DANH SÁCH SKU
        // ========================================

        const skuRecords = await tx.inventorySku.findMany({
          where: {
            inventory_sku_code: {
              in: skuCodes,
            },
          },
          select: {
            inventory_sku_id: true,
            inventory_sku_code: true,
          },
        });

        const skuIds = skuRecords.map(
          (sku) => sku.inventory_sku_id,
        );

        const skuMap = new Map(
          skuRecords.map((sku) => [
            sku.inventory_sku_code,
            sku.inventory_sku_id,
          ]),
        );

        // ========================================
        // 7. LẤY SỐ LƯỢNG INVENTORY STOCK
        // ========================================

        const stocks = await tx.inventoryStock.findMany({
          where: {
            inventory_id: inventory.inventory_id,

            inventory_sku_id: {
              in: skuIds,
            },
          },
          select: {
            inventory_sku_id: true,
            inventory_stock_quantity: true,
          },
        });

        const stockMap = new Map(
          stocks.map((stock) => [
            stock.inventory_sku_id,
            stock.inventory_stock_quantity,
          ]),
        );

        // ========================================
        // 8. ĐẾM SERIAL AVAILABLE THEO SKU
        // ========================================

        const serialGroups =
          await tx.inventorySkuSerial.groupBy({
            by: ['inventory_sku_id'],

            where: {
              inventory_id: inventory.inventory_id,

              inventory_sku_id: {
                in: skuIds,
              },

              inventory_sku_serial_status_id:
                availableStatus.inventory_sku_serial_status_id,
            },

            _count: {
              _all: true,
            },
          });

        const serialMap = new Map(
          serialGroups.map((serial) => [
            serial.inventory_sku_id,
            serial._count._all,
          ]),
        );

        // ========================================
        // 9. KIỂM TRA TỪNG SẢN PHẨM
        // ========================================

        const results = requestedItems.map((item) => {
          const skuId = skuMap.get(item.sku);

          // SKU không tồn tại
          if (skuId === undefined) {
            return {
              sku: item.sku,
              requestedQuantity: item.quantity,
              availableQuantity: 0,
              available: false,
              status: 'SKU_NOT_FOUND',
              message: 'Không tìm thấy SKU trong hệ thống kho.',
            };
          }

          const stockQuantity =
            stockMap.get(skuId) ?? 0;

          const availableSerialQuantity =
            serialMap.get(skuId) ?? 0;

          // Số lượng thực tế có thể bán
          const availableQuantity = Math.max(
            0,
            Math.min(
              stockQuantity,
              availableSerialQuantity,
            ),
          );

          const available =
            availableQuantity >= item.quantity;

          return {
            sku: item.sku,

            requestedQuantity: item.quantity,

            availableQuantity,

            available,

            status: available
              ? 'AVAILABLE'
              : 'INSUFFICIENT_STOCK',

            message: available
              ? 'Sản phẩm đủ số lượng.'
              : `Sản phẩm không đủ số lượng (còn ${availableQuantity}, yêu cầu ${item.quantity}).`,
          };
        });

        // ========================================
        // 10. TỔNG HỢP KẾT QUẢ
        // ========================================

        const available = results.every(
          (item) => item.available,
        );

        return {
          branchId,

          available,

          checkedAt: new Date().toISOString(),

          message: available
            ? 'Tất cả sản phẩm đều đủ số lượng.'
            : 'Có sản phẩm không đủ tồn kho hoặc không tồn tại.',

          items: results,
        };
      },
      {
        isolationLevel: 'RepeatableRead',
      },
    );
  }
}