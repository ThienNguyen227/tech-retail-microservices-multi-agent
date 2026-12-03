import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class StockListService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================
  // 1. GET STOCK LIST
  // ========================================

  async getStockList(skus: string[]) {
    // ========================================
    // 1. NORMALIZE SKU LIST
    // ========================================

    const uniqueSkus = [
      ...new Set(skus.map((sku) => sku.trim())),
    ];

    // ========================================
    // 2. GET INVENTORIES AND SKU STOCKS
    // ========================================

    const [inventories, inventorySkus] = await Promise.all([
      this.prisma.inventory.findMany({
        select: {
          inventory_id: true,
          inventory_branch_id: true,
        },
        orderBy: {
          inventory_id: 'asc',
        },
      }),

      this.prisma.inventorySku.findMany({
        where: {
          inventory_sku_code: {
            in: uniqueSkus,
          },
        },

        select: {
          inventory_sku_code: true,

          stocks: {
            select: {
              inventory_id: true,
              inventory_stock_quantity: true,
            },
          },
        },
      }),
    ]);

    // ========================================
    // 3. CREATE SKU MAP
    // ========================================

    const skuMap = new Map(
      inventorySkus.map((item) => [
        item.inventory_sku_code,
        item,
      ]),
    );

    // ========================================
    // 4. BUILD STOCK LIST
    // ========================================

    const products = uniqueSkus.map((sku) => {
      const inventorySku = skuMap.get(sku);

      // SKU không tồn tại
      if (!inventorySku) {
        return {
          sku,
          found: false,
          total_quantity: 0,
          inventories: [],
        };
      }

      // Tạo Map tồn kho theo inventory_id
      const stockMap = new Map(
        inventorySku.stocks.map((stock) => [
          stock.inventory_id,
          stock.inventory_stock_quantity,
        ]),
      );

      // Lấy tồn kho của SKU tại tất cả các kho
      const inventoryList = inventories.map((inventory) => ({
        inventory_id: inventory.inventory_id,

        branch_id: inventory.inventory_branch_id,

        quantity:
          stockMap.get(inventory.inventory_id) ?? 0,
      }));

      // Tính tổng tồn kho
      const totalQuantity = inventoryList.reduce(
        (total, inventory) => total + inventory.quantity,
        0,
      );

      return {
        sku,
        found: true,
        total_quantity: totalQuantity,
        inventories: inventoryList,
      };
    });

    // ========================================
    // 5. RETURN RESPONSE
    // ========================================

    return {
      products,
    };
  }
}