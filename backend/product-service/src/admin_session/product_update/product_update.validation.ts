import { BadRequestException } from '@nestjs/common';

export type ProductKind = 'phone' | 'laptop' | 'tablet';
type Rule = 'string' | 'strings' | 'integer' | 'boolean' | 'stringOrStrings';
type GroupRules = Record<string, Rule>;

const strings = (...fields: string[]): GroupRules =>
  Object.fromEntries(fields.map((field) => [field, 'string' as const]));
const arrays = (...fields: string[]): GroupRules =>
  Object.fromEntries(fields.map((field) => [field, 'strings' as const]));

// Các trường khai báo trong Product Schema. Không nhận tên trường MongoDB tùy ý.
const common = {
  specifications: strings('chip', 'ram', 'storage', 'rearCamera', 'frontCamera', 'battery'),
  connectivity: {
    ...strings('mobileNetwork', 'simType', 'voiceCallSupport', 'bluetooth', 'connectorPort', 'headphoneJack', 'otherConnectivity'),
    ...arrays('wifi', 'gps'),
  },
  designAndMaterials: strings('designType', 'materials', 'dimensions', 'weight', 'releaseDate'),
};
const RULES: Record<ProductKind, Record<string, GroupRules>> = {
  phone: {
    ...common,
    performanceAndStorage: strings('os', 'cpu', 'cpuSpeed', 'gpu', 'ram', 'internalStorage', 'usableStorage', 'contactsStorage'),
    cameraAndScreen: {
      ...strings('rearCameraResolution', 'frontCameraResolution', 'screenTechnology', 'screenResolution', 'screenSize', 'refreshRate', 'maxBrightness', 'touchScreenGlass'),
      ...arrays('rearVideoRecording', 'rearCameraFeatures', 'frontCameraFeatures'),
      rearFlashlight: 'boolean',
    },
    batteryAndCharge: { ...strings('batteryType', 'maxChargingPower', 'batteryLife'), ...arrays('batteryFeatures') },
    utilities: {
      ...strings('waterResistance', 'advancedSecurity'),
      ...arrays('supportedVideoFormats', 'supportedAudioFormats', 'specialFeatures'),
      audioRecording: 'stringOrStrings',
    },
  },
  laptop: {
    specifications: common.specifications,
    processor: { ...strings('cpuTechnology', 'cpuSpeed'), cpuCores: 'integer', cpuThreads: 'integer' },
    graphics: strings('graphicsCard'),
    memoryAndStorage: strings('ram', 'ramType', 'ramBusSpeed', 'maxRamCapacity', 'storage'),
    display: { ...strings('screenSize', 'resolution', 'panelType', 'refreshRate', 'colorCoverage'), ...arrays('screenTechnology') },
    connectivityAndExpansion: {
      ...strings('memoryCardSlot', 'webcam', 'keyboardBacklight', 'security', 'cooling'),
      ...arrays('ports', 'wirelessConnectivity', 'audioTechnology'),
    },
    dimensionsAndBattery: {
      ...strings('battery', 'operatingSystem', 'dimensions', 'weight', 'material'), releaseYear: 'integer',
    },
  },
  tablet: {
    ...common,
    screen: strings('screenTechnology', 'screenSize'),
    operatingSystemAndCpu: strings('operatingSystem', 'cpu', 'cpuSpeed', 'gpu'),
    memoryAndStorage: strings('randomAccessMemory', 'usableStorage', 'externalMemoryCard', 'storage'),
    rearCamera: arrays('rearVideoRecording', 'rearCameraFeatures'),
    frontCamera: strings('frontCameraFeatures'),
    batteryAndCharge: strings('batteryType', 'maxChargingPower', 'batteryCapacity', 'batteryTechnology', 'chargerIncluded'),
    utilities: { ...strings('waterResistance', 'radio'), ...arrays('specialFeatures'), audioRecording: 'stringOrStrings' },
  },
};

export function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
export function asObject(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(`${label} phải là object.`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new BadRequestException(`${label} không hợp lệ.`);
  }
  return value as Record<string, unknown>;
}
export function text(value: unknown, label: string, maxLength = 2000): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new BadRequestException(`${label} phải là chuỗi không rỗng, tối đa ${maxLength} ký tự.`);
  }
  return value.trim();
}
function stringList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length > 200) {
    throw new BadRequestException(`${label} phải là mảng chuỗi, tối đa 200 phần tử.`);
  }
  return value.map((item: unknown) => text(item, label));
}
function validateValue(value: unknown, rule: Rule, path: string): unknown {
  switch (rule) {
    case 'string': return text(value, path);
    case 'strings': return stringList(value, path);
    case 'stringOrStrings': return Array.isArray(value) ? stringList(value, path) : text(value, path);
    case 'integer':
      if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
      break;
    case 'boolean':
      if (typeof value === 'boolean') return value;
      break;
  }
  throw new BadRequestException(`Giá trị ${path} không đúng kiểu dữ liệu.`);
}

export type VariantPatch = { sku: string; price?: number; images?: string[] };
export type ValidatedPatch = {
  set: Record<string, unknown>;
  unset: Record<string, 1>;
  variants: VariantPatch[];
  image?: string;
  brandId?: string;
};

export function validateProductPatch(body: unknown, kind: ProductKind): ValidatedPatch {
  const input = asObject(body, 'Dữ liệu cập nhật');
  const result: ValidatedPatch = { set: {}, unset: {}, variants: [] };
  const groups = RULES[kind];
  const summary = kind === 'laptop' ? ['ram', 'ssd'] : ['screenTech', 'screenSize'];
  for (const [key, value] of Object.entries(input)) {
    if (key === 'name') {
      result.set.name = text(value, 'Tên sản phẩm', 250);
    } else if (key === 'slug') {
      const slug = text(value, 'Slug', 250);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new BadRequestException('Slug không hợp lệ.');
      result.set.slug = slug;
    } else if (key === 'brandId') {
      result.brandId = text(value, 'ID thương hiệu', 100);
    } else if (key === 'image') {
      result.image = text(value, 'Ảnh đại diện', 500);
    } else if (summary.includes(key)) {
      if (value === null) result.unset[key] = 1;
      else result.set[key] = text(value, key, 250);
    } else if (key === 'variants') {
      if (!Array.isArray(value) || !value.length || value.length > 200) {
        throw new BadRequestException('variants phải chứa từ 1 đến 200 biến thể cần cập nhật.');
      }
      const seen = new Set<string>();
      for (const raw of value) {
        const item = asObject(raw, 'Biến thể');
        if (Object.keys(item).some((field) => !['sku', 'price', 'images'].includes(field))) {
          throw new BadRequestException('Chỉ được cập nhật giá và hình ảnh của SKU hiện có.');
        }
        const sku = text(item.sku, 'SKU', 200);
        if (seen.has(sku)) throw new BadRequestException(`SKU bị lặp: ${sku}`);
        seen.add(sku);
        const patch: VariantPatch = { sku };
        if (hasOwn(item, 'price')) {
          const price = item.price;
          if (typeof price !== 'number' || !Number.isSafeInteger(price) || price < 0) {
            throw new BadRequestException(`Giá của ${sku} phải là số nguyên VND không âm.`);
          }
          patch.price = price;
        }
        if (hasOwn(item, 'images')) {
          if (!Array.isArray(item.images) || !item.images.length || item.images.length > 20) {
            throw new BadRequestException(`SKU ${sku} cần từ 1 đến 20 ảnh.`);
          }
          patch.images = [...new Set(item.images.map((image: unknown) => text(image, 'Tên ảnh', 500)))];
        }
        if (patch.price === undefined && patch.images === undefined) throw new BadRequestException(`Không có dữ liệu cập nhật cho ${sku}.`);
        result.variants.push(patch);
      }
    } else if (hasOwn(groups, key)) {
      const group = asObject(value, key);
      for (const [field, fieldValue] of Object.entries(group)) {
        if (!hasOwn(groups[key], field)) throw new BadRequestException(`Không hỗ trợ thuộc tính ${key}.${field}.`);
        const path = `${key}.${field}`;
        // null xóa trường thông số tùy chọn; trường không gửi giữ nguyên.
        if (fieldValue === null) result.unset[path] = 1;
        else result.set[path] = validateValue(fieldValue, groups[key][field], path);
      }
    } else {
      throw new BadRequestException(`Không hỗ trợ cập nhật trường ${key}.`);
    }
  }
  if (!Object.keys(result.set).length && !Object.keys(result.unset).length && !result.variants.length && result.image === undefined && result.brandId === undefined) {
    throw new BadRequestException('Không có thông tin cần cập nhật.');
  }
  return result;
}
