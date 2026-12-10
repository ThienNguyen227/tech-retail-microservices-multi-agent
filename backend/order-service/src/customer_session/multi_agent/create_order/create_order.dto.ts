import {
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  IsString,
  IsNotEmpty,
  IsNumber,
  IsInt,
  IsOptional,
  IsIn,
  Min,
  Max,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class MultiAgentOrderItemDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  sku: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  productName: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  quantity: number;
}

export class MultiAgentCreateOrderDto {
  @IsIn(['HOME_DELIVERY', 'STORE_PICKUP'])
  fulfillmentType: 'HOME_DELIVERY' | 'STORE_PICKUP';

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  branchId: number;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  recipientName: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  recipientPhone: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  addressLine: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  ward: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  province: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MultiAgentOrderItemDto)
  items: MultiAgentOrderItemDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  couponId?: number;

  @IsIn(['COD', 'MOMO', 'VNPAY'])
  paymentMethod: 'COD' | 'MOMO' | 'VNPAY';

  // Tổng tiền khách hàng đã xác nhận.
  @IsNumber()
  @Min(0)
  expectedTotalAmount: number;
}