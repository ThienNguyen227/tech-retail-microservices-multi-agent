import { IsIn, IsOptional, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class GetEmployeeListDto {
  @IsOptional()
  @IsString({ message: 'Từ khóa tìm kiếm phải là chuỗi ký tự.' })
  search?: string;

  @IsOptional()
  @IsString({ message: 'Vai trò phải là chuỗi ký tự.' })
  @IsIn(['ADMIN', 'EMPLOYEE', 'MANAGER', 'CUSTOMER'], {message: 'Vai trò chỉ được phép là ADMIN, EMPLOYEE, MANAGER hoặc CUSTOMER.'})
  role?: string;

  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER'], {
    message: 'Giới tính chỉ được phép là MALE, FEMALE hoặc OTHER.',
  })
  gender?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'BLOCKED'], {
    message: 'Trạng thái nhân viên chỉ được phép là ACTIVE, INACTIVE hoặc BLOCKED.',
  })
  status?: string;

  // Lọc theo chi nhánh.
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'ID chi nhánh phải là số nguyên.' })
  @Min(1)
  @Max(2147483647)
  branchId?: number;
}
