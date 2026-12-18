import {
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  ValidateIf,
  IsInt,
  Min,
  Max,
  IsString,
  ArrayNotEmpty,
  ArrayUnique,
  MaxLength,
  Matches,
} from 'class-validator';

export class UpdateEmployeeListDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(20)
  @Matches(/\S/, {
    message: 'Mã nhân viên không được để trống.',
  })
  employee_code?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, {
    message: 'Họ tên không được để trống.',
  })
  employee_full_name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  employee_gender?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateString()
  employee_date_of_birth?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(255)
  @Matches(/\S/, {
    message: 'Địa chỉ không được để trống.',
  })
  employee_address?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['ACTIVE', 'INACTIVE', 'BLOCKED'])
  employee_status?: string;

  // undefined: giữ nguyên; null: hủy phân công; number: phân công.
  @IsOptional()
  @IsInt({ message: 'ID chi nhánh phải là số nguyên.' })
  @Min(1)
  @Max(2147483647)
  employee_branch_id?: number | null;

  // Một user có thể có nhiều role
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty({
    message: 'Danh sách role không được để trống.',
  })
  @ArrayUnique({
    message: 'Danh sách role không được chứa role trùng lặp.',
  })
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  roles?: string[];
}
