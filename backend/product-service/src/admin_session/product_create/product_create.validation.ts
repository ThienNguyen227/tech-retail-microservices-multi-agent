import { BadRequestException } from '@nestjs/common';
import {
  asObject, hasOwn, text, validateProductPatch,
} from '../product_update/product_update.validation';
import type { ProductKind } from '../product_update/product_update.validation';

export type CreateVariant = {
  sku: string;
  slug: string;
  color: string;
  colorSlug: string;
  storage?: string;
  ram?: string;
  ssd?: string;
  price: number;
  images: string[];
};

export type CreateProductInput = Record<string, unknown> & {
  name: string;
  slug: string;
  categoryId: string;
  brandId: string;
  image: string;
  variants: CreateVariant[];
};

function slugValue(value: unknown, label: string): string {
  const slug = text(value, label, 250);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new BadRequestException(`${label} không hợp lệ.`);
  }
  return slug;
}

// Chỉ chấp nhận tên file, không nhận URL hoặc đường dẫn từ client.
export function imageName(value: unknown): string {
  const name = text(value, 'Tên ảnh', 200);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}\.(webp|png|jpe?g|gif|avif)$/i.test(name)) {
    throw new BadRequestException('Tên ảnh không hợp lệ. Hãy upload ảnh trước.');
  }
  return name;
}

function createVariant(value: unknown, kind: ProductKind): CreateVariant {
  const input = asObject(value, 'Biến thể');
  const allowed = new Set([
    'sku', 'slug', 'color', 'colorSlug', 'price', 'images',
    ...(kind === 'laptop' ? ['ram', 'ssd'] : ['storage']),
  ]);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) throw new BadRequestException(`Không hỗ trợ trường biến thể ${key}.`);
  }
  const sku = text(input.sku, 'SKU', 200);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(sku)) {
    throw new BadRequestException('SKU chỉ chứa chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.');
  }
  const price = input.price;
  if (typeof price !== 'number' || !Number.isSafeInteger(price) || price < 0) {
    throw new BadRequestException(`Giá SKU ${sku} phải là số nguyên VND không âm.`);
  }
  if (!Array.isArray(input.images) || input.images.length < 1 || input.images.length > 20) {
    throw new BadRequestException(`SKU ${sku} cần từ 1 đến 20 ảnh.`);
  }
  return {
    sku,
    slug: slugValue(input.slug, 'Slug biến thể'),
    color: text(input.color, 'Màu sắc', 250),
    colorSlug: slugValue(input.colorSlug, 'Slug màu'),
    price,
    images: [...new Set(input.images.map(imageName))],
    ...(kind === 'laptop'
      ? { ram: text(input.ram, 'RAM', 250), ssd: text(input.ssd, 'SSD', 250) }
      : { storage: text(input.storage, 'Dung lượng lưu trữ', 250) }),
  };
}

export function getCreateCategoryId(body: unknown): string {
  return text(asObject(body, 'Dữ liệu sản phẩm').categoryId, 'Danh mục', 100);
}

export function validateCreateProduct(body: unknown, kind: ProductKind): CreateProductInput {
  const input = asObject(body, 'Dữ liệu sản phẩm');
  const categoryId = getCreateCategoryId(input);
  const name = text(input.name, 'Tên sản phẩm', 250);
  const slug = slugValue(input.slug, 'Slug sản phẩm');
  const brandId = text(input.brandId, 'Thương hiệu', 100);
  const image = imageName(input.image);

  if (!Array.isArray(input.variants) || input.variants.length < 1 || input.variants.length > 200) {
    throw new BadRequestException('Sản phẩm cần từ 1 đến 200 biến thể.');
  }
  const variants = input.variants.map((variant) => createVariant(variant, kind));
  if (new Set(variants.map((item) => item.sku)).size !== variants.length) {
    throw new BadRequestException('SKU bị trùng trong sản phẩm.');
  }
  if (new Set(variants.map((item) => item.slug)).size !== variants.length) {
    throw new BadRequestException('Slug biến thể bị trùng trong sản phẩm.');
  }

  // Dùng lại whitelist thông số theo danh mục từ Product Update.
  // Không chuyển variants vào validator PATCH vì create có cấu trúc SKU đầy đủ.
  const common: Record<string, unknown> = { name, slug, brandId, image };
  for (const [key, value] of Object.entries(input)) {
    if (['categoryId', 'variants', 'name', 'slug', 'brandId', 'image'].includes(key)) continue;
    // Object.defineProperty tránh setter __proto__ khi xử lý dữ liệu chưa xác thực.
    Object.defineProperty(common, key, { value, enumerable: true, writable: true, configurable: true });
  }
  const validated = validateProductPatch(common, kind);
  const result: CreateProductInput = { name, slug, brandId, categoryId, image, variants };

  // Chỉ các đường dẫn đã được whitelist mới được chuyển thành object lồng nhau.
  // Các trường tùy chọn null được bỏ qua khi tạo mới.
  for (const [path, value] of Object.entries(validated.set)) {
    if (!path.includes('.')) {
      result[path] = value;
      continue;
    }
    const [group, field] = path.split('.');
    if (!hasOwn(result, group)) result[group] = {};
    (result[group] as Record<string, unknown>)[field] = value;
  }
  return result;
}
