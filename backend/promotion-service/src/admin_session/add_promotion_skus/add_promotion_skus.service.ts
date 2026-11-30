import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AddPromotionSkusService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. (POST) ADD PROMOTION SKUS
  async addPromotionSkus(
    accessToken: string,
    promotionId: number,
    payload: {
      skus: {
        promotion_sku_sku: string;
        promotion_sku_discount_value: number;
        promotion_sku_promotion_discount_type_id: number;
      }[];
    },
  ) {
    // =========================================
    // 1. CHECK PERMISSION
    // =========================================

    const userServiceUrl = process.env.USER_SERVICE_URL;

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ user-service.',
      );
    }

    let allowed: boolean;

    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: 'promotion-sku:create',
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          timeout: 10000,
        },
      );

      allowed = response.data.allowed;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (error.response?.status === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền kiểm tra quyền truy cập.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ user-service.',
      );
    }

    if (allowed !== true) {
      throw new ForbiddenException(
        'Bạn không có quyền thêm SKU vào chương trình khuyến mãi.',
      );
    }

    // =========================================
    // 2. VALIDATE INPUT
    // =========================================

    if (!Number.isInteger(promotionId) || promotionId <= 0) {
      throw new BadRequestException(
        'ID chương trình khuyến mãi không hợp lệ.',
      );
    }

    if (
      !Array.isArray(payload.skus) ||
      payload.skus.length === 0 ||
      payload.skus.length > 500
    ) {
      throw new BadRequestException(
        'Danh sách SKU phải chứa từ 1 đến 500 phần tử.',
      );
    }

    const normalizedSkus = payload.skus.map((item) => ({
      promotion_sku_sku: item.promotion_sku_sku.trim(),

      promotion_sku_discount_value:
        item.promotion_sku_discount_value,

      promotion_sku_promotion_discount_type_id:
        item.promotion_sku_promotion_discount_type_id,
    }));

    const skuCodes = normalizedSkus.map(
      (item) => item.promotion_sku_sku,
    );

    if (skuCodes.some((sku) => !sku)) {
      throw new BadRequestException(
        'SKU không được để trống.',
      );
    }

    // =========================================
    // 3. CHECK DUPLICATE SKU IN REQUEST
    // =========================================

    const skuSet = new Set<string>();
    const duplicateSkus = new Set<string>();

    for (const sku of skuCodes) {
      if (skuSet.has(sku)) {
        duplicateSkus.add(sku);
      }

      skuSet.add(sku);
    }

    if (duplicateSkus.size > 0) {
      throw new BadRequestException({
        message: 'Danh sách gửi lên chứa SKU bị trùng.',
        duplicateSkus: Array.from(duplicateSkus),
      });
    }

    try {
      // =========================================
      // 4. CHECK PROMOTION
      // =========================================

      const promotion = await this.prisma.promotion.findUnique({
        where: {
          promotion_id: promotionId,
        },

        include: {
          promotion_type: true,
          promotion_status: true,
        },
      });

      if (!promotion) {
        throw new NotFoundException(
          'Chương trình khuyến mãi không tồn tại.',
        );
      }

      if (
        promotion.promotion_type.promotion_type_code !==
        'DIRECT_DISCOUNT'
      ) {
        throw new BadRequestException(
          'Chỉ được phép thêm SKU vào chương trình giảm giá trực tiếp.',
        );
      }

      if (
        !['DRAFT', 'SCHEDULED'].includes(
          promotion.promotion_status.promotion_status_code,
        )
      ) {
        throw new BadRequestException(
          'Chỉ được phép thêm SKU khi chương trình ở trạng thái DRAFT hoặc SCHEDULED.',
        );
      }

      // =========================================
      // 5. CHECK DISCOUNT TYPES
      // =========================================

      const discountTypeIds = [
        ...new Set(
          normalizedSkus.map(
            (item) =>
              item.promotion_sku_promotion_discount_type_id,
          ),
        ),
      ];

      const discountTypes =
        await this.prisma.promotionDiscountType.findMany({
          where: {
            promotion_discount_type_id: {
              in: discountTypeIds,
            },
          },
        });

      const discountTypeMap = new Map(
        discountTypes.map((item) => [
          item.promotion_discount_type_id,
          item.promotion_discount_type_code,
        ]),
      );

      // =========================================
      // 6. VALIDATE DISCOUNT VALUES
      // =========================================

      for (const item of normalizedSkus) {
        const discountTypeCode = discountTypeMap.get(
          item.promotion_sku_promotion_discount_type_id,
        );

        if (!discountTypeCode) {
          throw new BadRequestException(
            `Loại giảm giá của SKU ${item.promotion_sku_sku} không tồn tại.`,
          );
        }

        const discountValue =
          item.promotion_sku_discount_value;

        if (
          !Number.isFinite(discountValue) ||
          discountValue <= 0 ||
          discountValue > 9999999999999.99
        ) {
          throw new BadRequestException(
            `Giá trị giảm giá của SKU ${item.promotion_sku_sku} không hợp lệ.`,
          );
        }

        if (
          discountTypeCode === 'PERCENTAGE' &&
          discountValue > 100
        ) {
          throw new BadRequestException(
            `Mức giảm phần trăm của SKU ${item.promotion_sku_sku} không được vượt quá 100%.`,
          );
        }

        if (
          !['PERCENTAGE', 'FIXED_AMOUNT'].includes(
            discountTypeCode,
          )
        ) {
          throw new BadRequestException(
            `Loại giảm giá của SKU ${item.promotion_sku_sku} không được hỗ trợ.`,
          );
        }
      }

      // =========================================
      // 7. CHECK SKU FROM PRODUCT SERVICE
      // =========================================

      // await this.validateProductSkus(skuCodes);

      // =========================================
      // 8. ADD PROMOTION SKUS WITH TRANSACTION
      // =========================================

      const result = await this.prisma.$transaction(
        async (tx) => {
          // Kiểm tra lại chương trình bên trong Transaction
          // để tránh thay đổi trạng thái trong lúc gọi Product Service.

          const currentPromotion =
            await tx.promotion.findUnique({
              where: {
                promotion_id: promotionId,
              },

              include: {
                promotion_type: true,
                promotion_status: true,
              },
            });

          if (!currentPromotion) {
            throw new NotFoundException(
              'Chương trình khuyến mãi không tồn tại.',
            );
          }

          if (
            currentPromotion.promotion_type
              .promotion_type_code !== 'DIRECT_DISCOUNT'
          ) {
            throw new BadRequestException(
              'Chương trình không phải loại giảm giá trực tiếp.',
            );
          }

          if (
            !['DRAFT', 'SCHEDULED'].includes(
              currentPromotion.promotion_status
                .promotion_status_code,
            )
          ) {
            throw new ConflictException(
              'Trạng thái chương trình đã thay đổi. Không thể thêm SKU.',
            );
          }

          // =====================================
          // 9. CHECK EXISTING PROMOTION SKUS
          // =====================================

          const existingSkus =
            await tx.promotionSKU.findMany({
              where: {
                promotion_sku_promotion_id: promotionId,

                promotion_sku_sku: {
                  in: skuCodes,
                },
              },

              select: {
                promotion_sku_sku: true,
              },
            });

          if (existingSkus.length > 0) {
            throw new ConflictException({
              message:
                'Một số SKU đã tồn tại trong chương trình khuyến mãi.',

              existingSkus: existingSkus.map(
                (item) => item.promotion_sku_sku,
              ),
            });
          }

          // =====================================
          // 10. CREATE PROMOTION SKUS
          // =====================================

          const created = await tx.promotionSKU.createMany({
            data: normalizedSkus.map((item) => ({
              promotion_sku_sku:
                item.promotion_sku_sku,

              promotion_sku_discount_value:
                new Prisma.Decimal(
                  item.promotion_sku_discount_value,
                ),

              promotion_sku_promotion_id:
                promotionId,

              promotion_sku_promotion_discount_type_id:
                item.promotion_sku_promotion_discount_type_id,
            })),
          });

          // =====================================
          // 11. RETURN UPDATED PROMOTION
          // =====================================

          const updatedPromotion =
            await tx.promotion.update({
              where: {
                promotion_id: promotionId,
              },

              data: {
                promotion_updated_at: new Date(),
              },

              include: {
                // PROMOTION TYPE
                promotion_type: {
                  select: {
                    promotion_type_id: true,
                    promotion_type_code: true,
                    promotion_type_name: true,
                  },
                },

                // PROMOTION STATUS
                promotion_status: {
                  select: {
                    promotion_status_id: true,
                    promotion_status_code: true,
                    promotion_status_name: true,
                  },
                },

                // PROMOTION SKU
                promotion_skus: {
                  include: {
                    promotion_discount_type: {
                      select: {
                        promotion_discount_type_id: true,
                        promotion_discount_type_code: true,
                        promotion_discount_type_name: true,
                      },
                    },
                  },

                  orderBy: {
                    promotion_sku_id: 'asc',
                  },
                },

                // PROMOTION COUPON
                promotion_coupons: {
                  include: {
                    promotion_discount_type: {
                      select: {
                        promotion_discount_type_id: true,
                        promotion_discount_type_code: true,
                        promotion_discount_type_name: true,
                      },
                    },
                  },

                  orderBy: {
                    promotion_coupon_id: 'asc',
                  },
                },

                // COUNT
                _count: {
                  select: {
                    promotion_skus: true,
                    promotion_coupons: true,
                  },
                },
              },
            });

          return {
            addedCount: created.count,
            promotion: updatedPromotion,
          };
        },

        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      // =========================================
      // 12. RETURN RESULT
      // =========================================

      return {
        success: true,
        message: `Thêm thành công ${result.addedCount} SKU vào chương trình khuyến mãi.`,
        addedCount: result.addedCount,
        data: result.promotion,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError
      ) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'SKU đã tồn tại trong chương trình khuyến mãi.',
          );
        }

        if (error.code === 'P2034') {
          throw new ConflictException(
            'Chương trình đang được cập nhật. Vui lòng thử lại.',
          );
        }
      }

      console.error('ADD PROMOTION SKUS ERROR:', error);

      throw new InternalServerErrorException(
        'Không thể thêm SKU vào chương trình khuyến mãi.',
      );
    }
  }

  // ==========================================================
  // VALIDATE PRODUCT SKUS
  // ==========================================================

  // private async validateProductSkus(skus: string[]) {
  //   const productServiceUrl =
  //     process.env.PRODUCT_SERVICE_URL?.replace(/\/+$/, '');

  //   if (!productServiceUrl) {
  //     throw new ServiceUnavailableException(
  //       'Chưa cấu hình địa chỉ product-service.',
  //     );
  //   }

  //   const foundSkus = new Set<string>();

  //   // Product Service chỉ hỗ trợ tối đa 100 SKU mỗi lần.
  //   const batchSize = 100;

  //   try {
  //     for (
  //       let index = 0;
  //       index < skus.length;
  //       index += batchSize
  //     ) {
  //       const batch = skus.slice(
  //         index,
  //         index + batchSize,
  //       );

  //       const queryParams = new URLSearchParams();

  //       for (const sku of batch) {
  //         queryParams.append('skus', sku);
  //       }

  //       const response = await axios.get<{
  //         requestedCount: number;
  //         foundCount: number;
  //         notFoundSkus: string[];
  //         products: {
  //           sku: string;
  //           price: number | string;
  //         }[];
  //       }>(
  //         `${productServiceUrl}/api/v1/ai/product-service/prices?${queryParams.toString()}`,
  //         {
  //           timeout: 10000,
  //         },
  //       );

  //       if (!Array.isArray(response.data?.products)) {
  //         throw new Error(
  //           'Response từ Product Service không hợp lệ.',
  //         );
  //       }

  //       for (const product of response.data.products) {
  //         if (
  //           typeof product?.sku === 'string' &&
  //           batch.includes(product.sku)
  //         ) {
  //           foundSkus.add(product.sku);
  //         }
  //       }
  //     }
  //   } catch (error) {
  //     console.error('VALIDATE PRODUCT SKUS ERROR:', error);

  //     throw new ServiceUnavailableException(
  //       'Không thể xác minh SKU từ Product Service.',
  //     );
  //   }

  //   const notFoundSkus = skus.filter(
  //     (sku) => !foundSkus.has(sku),
  //   );

  //   if (notFoundSkus.length > 0) {
  //     throw new BadRequestException({
  //       message: 'Một số SKU không tồn tại trong Product Service.',
  //       notFoundSkus,
  //     });
  //   }
  // }
}