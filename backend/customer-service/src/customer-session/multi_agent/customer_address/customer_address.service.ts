import {
  Injectable, BadRequestException, NotFoundException, ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Customer_Address } from '@prisma/client';

import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreateCustomerAddressDto,
  UpdateCustomerAddressDto,
} from './customer_address.controller';

@Injectable()
export class CustomerAddressService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== HELPER METHODS ====================

  // CHECK ADDRESS ID
  private parseAddressId(addressId: string): bigint {
    if (!/^[1-9]\d*$/.test(addressId)) {
      throw new BadRequestException('ID địa chỉ không hợp lệ!');
    }

    const id = BigInt(addressId);

    if (id > 9223372036854775807n) {
      throw new BadRequestException('ID địa chỉ không hợp lệ!');
    }

    return id;
  }

  // GET CUSTOMER ID
  private async getCustomerId(tx: Prisma.TransactionClient, userId: string) {
    const customer = await tx.customer.findUnique({
      where: {
        customer_user_id: BigInt(userId),
      },
      select: {
        customer_id: true,
      },
    });

    if (!customer) {
      throw new NotFoundException('Không tìm thấy thông tin khách hàng!');
    }

    return customer.customer_id;
  }

  // CHECK ADDRESS OWNERSHIP
  private async getCustomerAddress(
    tx: Prisma.TransactionClient,
    customerId: bigint,
    addressId: bigint,
  ) {
    const address = await tx.customer_Address.findFirst({
      where: {
        customer_address_id: addressId,
        customer_address_customer_id: customerId,
      },
    });

    if (!address) {
      throw new NotFoundException('Không tìm thấy địa chỉ hoặc bạn không có quyền truy cập!');
    }

    return address;
  }

  // FORMAT RESPONSE
  private formatAddress(address: Customer_Address) {
    return {
      ...address,
      customer_address_id: address.customer_address_id.toString(),
      customer_address_customer_id: address.customer_address_customer_id.toString(),
    };
  }

  // TRANSACTION WITH RETRY
  private async runTransaction<T>(callback: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(callback, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
          if (attempt >= 3) {
            throw new ConflictException('Dữ liệu địa chỉ đang được cập nhật. Vui lòng thử lại!');
          }

          continue;
        }

        throw error;
      }
    }
  }

  // ==================== API METHODS ====================

  // 1. (POST) CUSTOMER-ADDRESS
  async createCustomerAddress(userId: string, dto: CreateCustomerAddressDto) {
    const address = await this.runTransaction(async (tx) => {
      const customerId = await this.getCustomerId(tx, userId);

      // Kiểm tra số lượng địa chỉ hiện tại
      const addressCount = await tx.customer_Address.count({
        where: {
          customer_address_customer_id: customerId,
        },
      });

      // Địa chỉ đầu tiên tự động trở thành mặc định
      const isDefault = addressCount === 0 || dto.customer_address_default === true;

      // Bỏ mặc định của các địa chỉ cũ
      if (isDefault) {
        await tx.customer_Address.updateMany({
          where: {
            customer_address_customer_id: customerId,
            customer_address_default: true,
          },
          data: {
            customer_address_default: false,
          },
        });
      }

      return tx.customer_Address.create({
        data: {
          customer_address_customer_id: customerId,
          customer_address_line: dto.customer_address_line.trim(),
          customer_address_ward: dto.customer_address_ward.trim(),
          customer_address_province: dto.customer_address_province.trim(),
          customer_address_default: isDefault,
        },
      });
    });

    return {
      message: 'Thêm địa chỉ thành công!',
      data: this.formatAddress(address),
    };
  }

  // 2. (PATCH) CUSTOMER-ADDRESS
  async updateCustomerAddress(userId: string, addressId: string, dto: UpdateCustomerAddressDto) {
    const id = this.parseAddressId(addressId);

    if (
      dto.customer_address_line === undefined &&
      dto.customer_address_ward === undefined &&
      dto.customer_address_province === undefined
    ) {
      throw new BadRequestException('Vui lòng cung cấp ít nhất một thông tin cần cập nhật!');
    }

    const address = await this.runTransaction(async (tx) => {
      const customerId = await this.getCustomerId(tx, userId);

      // Kiểm tra quyền sở hữu địa chỉ
      await this.getCustomerAddress(tx, customerId, id);

      return tx.customer_Address.update({
        where: {
          customer_address_id: id,
        },
        data: {
          ...(dto.customer_address_line !== undefined && {
            customer_address_line: dto.customer_address_line.trim(),
          }),
          ...(dto.customer_address_ward !== undefined && {
            customer_address_ward: dto.customer_address_ward.trim(),
          }),
          ...(dto.customer_address_province !== undefined && {
            customer_address_province: dto.customer_address_province.trim(),
          }),
        },
      });
    });

    return {
      message: 'Cập nhật địa chỉ thành công!',
      data: this.formatAddress(address),
    };
  }

  // 3. (DELETE) CUSTOMER-ADDRESS
  async deleteCustomerAddress(userId: string, addressId: string) {
    const id = this.parseAddressId(addressId);

    await this.runTransaction(async (tx) => {
      const customerId = await this.getCustomerId(tx, userId);
      const address = await this.getCustomerAddress(tx, customerId, id);

      // Xóa địa chỉ
      await tx.customer_Address.delete({
        where: {
          customer_address_id: id,
        },
      });

      // Nếu xóa địa chỉ mặc định, chọn địa chỉ còn lại lâu nhất
      if (address.customer_address_default) {
        const nextAddress = await tx.customer_Address.findFirst({
          where: {
            customer_address_customer_id: customerId,
          },
          orderBy: {
            customer_address_id: 'asc',
          },
        });

        if (nextAddress) {
          await tx.customer_Address.updateMany({
            where: {
              customer_address_customer_id: customerId,
              customer_address_default: true,
            },
            data: {
              customer_address_default: false,
            },
          });

          await tx.customer_Address.update({
            where: {
              customer_address_id: nextAddress.customer_address_id,
            },
            data: {
              customer_address_default: true,
            },
          });
        }
      }
    });

    return {
      message: 'Xóa địa chỉ thành công!',
    };
  }

  // 4. (PATCH) DEFAULT CUSTOMER-ADDRESS
  async setDefaultCustomerAddress(userId: string, addressId: string) {
    const id = this.parseAddressId(addressId);

    const address = await this.runTransaction(async (tx) => {
      const customerId = await this.getCustomerId(tx, userId);

      // Kiểm tra quyền sở hữu địa chỉ
      await this.getCustomerAddress(tx, customerId, id);

      // Bỏ mặc định của các địa chỉ khác
      await tx.customer_Address.updateMany({
        where: {
          customer_address_customer_id: customerId,
          customer_address_default: true,
          customer_address_id: {
            not: id,
          },
        },
        data: {
          customer_address_default: false,
        },
      });

      // Thiết lập địa chỉ mặc định mới
      return tx.customer_Address.update({
        where: {
          customer_address_id: id,
        },
        data: {
          customer_address_default: true,
        },
      });
    });

    return {
      message: 'Thiết lập địa chỉ mặc định thành công!',
      data: this.formatAddress(address),
    };
  }
}