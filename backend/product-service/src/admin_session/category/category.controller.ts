import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { CategoryAdminService } from './category.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ============================================================
// 1. DTO - GET CATEGORY LIST
// ============================================================

class GetCategoryListDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

// ============================================================
// 2. DTO - CREATE CATEGORY
// ============================================================

class CreateCategoryDto {
  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'ID danh mục phải là chuỗi số nguyên dương.',
  })
  @MaxLength(30)
  id: string;

  @IsString()
  @Matches(/\S/, {
    message: 'Tên danh mục không được để trống.',
  })
  @MaxLength(200)
  name: string;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug danh mục không hợp lệ.',
  })
  @MaxLength(200)
  slug: string;

  @IsString()
  @Matches(/\S/, {
    message: 'Mô tả danh mục không được để trống.',
  })
  @MaxLength(2000)
  description: string;
}

// ============================================================
// 3. DTO - UPDATE CATEGORY
// ============================================================

class UpdateCategoryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/, {
    message: 'Tên danh mục không được để trống.',
  })
  @MaxLength(200)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug danh mục không hợp lệ.',
  })
  @MaxLength(200)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/, {
    message: 'Mô tả danh mục không được để trống.',
  })
  @MaxLength(2000)
  description?: string;
}

// ============================================================
// 4. CONTROLLER
// ============================================================

@Controller('api/v1/admin-session/product-service')
@UseGuards(JwtAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class CategoryAdminController {
  constructor(
    private readonly categoryAdminService: CategoryAdminService,
  ) {}

  // ==========================================================
  // GET ACCESS TOKEN
  // ==========================================================

  private getAccessToken(authorization: string): string {
    const accessToken = authorization
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!accessToken) {
      throw new UnauthorizedException(
        'Thiếu access token hoặc access token không hợp lệ.',
      );
    }

    return accessToken;
  }

  // 1. (GET) CATEGORY-LIST
  @Get('category-list')
  getCategoryList(
    @Headers('authorization') authorization: string,
    @Query() query: GetCategoryListDto,
  ) {
    return this.categoryAdminService.getCategoryList(
      this.getAccessToken(authorization),
      query.search,
    );
  }

  // 2. (POST) CREATE CATEGORY
  @Post('category')
  createCategory(
    @Headers('authorization') authorization: string,
    @Body() body: CreateCategoryDto,
  ) {
    return this.categoryAdminService.createCategory(
      this.getAccessToken(authorization),
      body,
    );
  }

  // 3. (PATCH) UPDATE CATEGORY
  @Patch('category/:id')
  updateCategory(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: UpdateCategoryDto,
  ) {
    return this.categoryAdminService.updateCategory(
      this.getAccessToken(authorization),
      id,
      body,
    );
  }

  // 4. (DELETE) DELETE CATEGORY
  @Delete('category/:id')
  deleteCategory(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
  ) {
    return this.categoryAdminService.deleteCategory(
      this.getAccessToken(authorization),
      id,
    );
  }
}