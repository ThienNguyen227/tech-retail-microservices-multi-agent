import {
  Injectable, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../../prisma/prisma.service';
import type { UpdateCustomerInformationDto } from './customer_information.controller';

// ==================== CUSTOMER SELECT ====================

const CUSTOMER_INFORMATION_SELECT = {
  customer_id: true,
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
    },
    orderBy: [
      { customer_address_default: 'desc' },
      { customer_address_id: 'asc' },
    ],
  },
} satisfies Prisma.CustomerSelect;

type CustomerInformation = Prisma.CustomerGetPayload<{
  select: typeof CUSTOMER_INFORMATION_SELECT;
}>;

// ==================== SERVICE ====================

@Injectable()
export class CustomerInformationService {
  constructor(private readonly prisma: PrismaService) {}

  // FORMAT RESPONSE
  private formatCustomerInformation(customer: CustomerInformation) {
    return {
      ...customer,
      customer_id: customer.customer_id.toString(),
      customer_date_of_birth: customer.customer_date_of_birth?.toISOString().split('T')[0] ?? null,

      addresses: customer.addresses.map((address) => ({
        ...address,
        customer_address_id: address.customer_address_id.toString(),
      })),
    };
  }

  // 1. (GET) CUSTOMER-INFORMATION
  async getCustomerInformation(userId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: {
        customer_user_id: BigInt(userId),
      },
      select: CUSTOMER_INFORMATION_SELECT,
    });

    if (!customer) {
      throw new NotFoundException('Không tìm thấy thông tin khách hàng!');
    }

    return this.formatCustomerInformation(customer);
  }

  // 2. (PATCH) CUSTOMER-INFORMATION
  async updateCustomerInformation(userId: string, dto: UpdateCustomerInformationDto) {
    // 1. VALIDATE INPUT
    if (
      dto.customer_full_name === null ||
      dto.customer_date_of_birth === null ||
      dto.customer_gender === null
    ) {
      throw new BadRequestException('Thông tin cập nhật không được có giá trị null!');
    }

    if (
      dto.customer_full_name === undefined &&
      dto.customer_date_of_birth === undefined &&
      dto.customer_gender === undefined
    ) {
      throw new BadRequestException('Vui lòng cung cấp ít nhất một thông tin cần cập nhật!');
    }

    // 2. UPDATE CUSTOMER
    try {
      const customer = await this.prisma.customer.update({
        where: {
          customer_user_id: BigInt(userId),
        },
        data: {
          ...(dto.customer_full_name !== undefined && {
            customer_full_name: dto.customer_full_name,
          }),
          ...(dto.customer_date_of_birth !== undefined && {
            customer_date_of_birth: new Date(`${dto.customer_date_of_birth}T00:00:00.000Z`),
          }),
          ...(dto.customer_gender !== undefined && {
            customer_gender: dto.customer_gender,
          }),
        },
        select: CUSTOMER_INFORMATION_SELECT,
      });

      // 3. RETURN RESPONSE
      return this.formatCustomerInformation(customer);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new NotFoundException('Không tìm thấy thông tin khách hàng!');
        }
      }

      throw error;
    }
  }
}