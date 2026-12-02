"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, UploadCloud, Save, CheckCircle2, AlertCircle, Loader2, X, Package, Info, Layers3, Settings2, ChevronDown, BatteryCharging, Cable, Camera, Cpu, Laptop, MemoryStick, Monitor, Shield, Smartphone, Wifi } from "lucide-react";
import { adminProductService } from "@/lib/axios/services/admin-services/product_service";
import type { CreateProductPayload, CreateProductVariantPayload, SpecificationValue as SpecificationPayloadValue } from "@/lib/axios/services/admin-services/product_service";

// ============================================================
// 1. TYPES & CONSTANTS
// ============================================================
const LIST_URL = "/admin/manage-product";
type CategoryOption = { id: string; name: string; slug: string };
type BrandOption = { id: string; name: string; slug: string; categoryId: string[] };
type ProductKind = "phone" | "laptop" | "tablet" | "other";
const INPUT_CLASS = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const BUTTON_CLASS = "product-ui-button inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const PRIMARY_CLASS = "product-ui-button inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

function getErrorMessage(error: unknown, fallback = "Không thể tải danh sách sản phẩm.") {
  const err = error as {
    response?: { status?: number; data?: { message?: string | string[] } };
    message?: string;
  } | null;
  const message = err?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  if (typeof message === "string" && message.trim()) return message;
  if (err?.response?.status === 401) return "Phiên đăng nhập đã hết hạn.";
  if (err?.response?.status === 403) return "Bạn không có quyền truy cập dữ liệu này.";
  if (!err?.response && err?.message === "Network Error") return "Không thể kết nối đến Product Service.";
  return err?.message || fallback;
}

const SPEC_GROUPS = [
  ["specifications", "Thông số tổng quan"],
  ["performanceAndStorage", "Hiệu năng và lưu trữ"],
  ["cameraAndScreen", "Camera và màn hình"],
  ["processor", "Bộ vi xử lý"],
  ["graphics", "Đồ họa"],
  ["display", "Màn hình"],
  ["connectivityAndExpansion", "Kết nối và mở rộng"],
  ["dimensionsAndBattery", "Kích thước và pin"],
  ["screen", "Màn hình"],
  ["operatingSystemAndCpu", "Hệ điều hành và CPU"],
  ["rearCamera", "Camera sau"],
  ["frontCamera", "Camera trước"],
  ["memoryAndStorage", "Bộ nhớ và lưu trữ"],
  ["batteryAndCharge", "Pin và sạc"],
  ["utilities", "Tiện ích"],
  ["connectivity", "Kết nối"],
  ["designAndMaterials", "Thiết kế và chất liệu"],
] as const;

type SpecGroup = (typeof SPEC_GROUPS)[number][0];

const SPEC_LABELS: Record<string, string> = {
  chip: "Chip xử lý", ram: "RAM", storage: "Dung lượng lưu trữ", ssd: "SSD",
  rearCamera: "Camera sau", frontCamera: "Camera trước", battery: "Pin",
  os: "Hệ điều hành", operatingSystem: "Hệ điều hành", cpu: "CPU", cpuSpeed: "Tốc độ CPU",
  gpu: "GPU", internalStorage: "Bộ nhớ trong", usableStorage: "Bộ nhớ khả dụng",
  contactsStorage: "Danh bạ", rearCameraResolution: "Độ phân giải camera sau",
  rearVideoRecording: "Quay video camera sau", rearFlashlight: "Đèn flash sau",
  rearCameraFeatures: "Tính năng camera sau", frontCameraResolution: "Độ phân giải camera trước",
  frontCameraFeatures: "Tính năng camera trước", screenTechnology: "Công nghệ màn hình",
  screenTech: "Công nghệ màn hình", screenResolution: "Độ phân giải màn hình", screenSize: "Kích thước màn hình",
  refreshRate: "Tần số quét", maxBrightness: "Độ sáng tối đa", touchScreenGlass: "Kính màn hình",
  cpuTechnology: "Công nghệ CPU", cpuCores: "Số nhân CPU", cpuThreads: "Số luồng CPU",
  graphicsCard: "Card đồ họa", resolution: "Độ phân giải", panelType: "Tấm nền", colorCoverage: "Độ phủ màu",
  ports: "Cổng kết nối", wirelessConnectivity: "Kết nối không dây", memoryCardSlot: "Khe thẻ nhớ",
  webcam: "Webcam", keyboardBacklight: "Đèn bàn phím", security: "Bảo mật", audioTechnology: "Công nghệ âm thanh",
  cooling: "Tản nhiệt", releaseYear: "Năm ra mắt", dimensions: "Kích thước", weight: "Khối lượng",
  material: "Chất liệu", materials: "Chất liệu", ramType: "Loại RAM", ramBusSpeed: "Tốc độ bus RAM",
  maxRamCapacity: "RAM tối đa", randomAccessMemory: "RAM", externalMemoryCard: "Thẻ nhớ ngoài",
  batteryType: "Loại pin", maxChargingPower: "Công suất sạc tối đa", batteryLife: "Thời lượng pin",
  batteryFeatures: "Tính năng pin", batteryCapacity: "Dung lượng pin", batteryTechnology: "Công nghệ pin",
  chargerIncluded: "Bộ sạc đi kèm", waterResistance: "Kháng nước", audioRecording: "Ghi âm",
  advancedSecurity: "Bảo mật nâng cao", supportedVideoFormats: "Định dạng video hỗ trợ",
  supportedAudioFormats: "Định dạng âm thanh hỗ trợ", specialFeatures: "Tính năng đặc biệt", radio: "Radio",
  mobileNetwork: "Mạng di động", simType: "Loại SIM", voiceCallSupport: "Hỗ trợ gọi điện",
  wifi: "Wi-Fi", gps: "GPS", bluetooth: "Bluetooth", connectorPort: "Cổng sạc / kết nối",
  headphoneJack: "Jack tai nghe", otherConnectivity: "Kết nối khác", designType: "Kiểu thiết kế",
  releaseDate: "Ngày ra mắt", rearFlash: "Đèn flash",
};

function specLabel(key: string) {
  return SPEC_LABELS[key] ?? key.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

type SpecRowDefinition = readonly [field: string, label: string];
type SpecSectionDefinition = {
  key: SpecGroup;
  title: string;
  subtitle: string;
  icon: typeof Settings2;
  rows: readonly SpecRowDefinition[];
};

const CATEGORY_SPEC_SECTIONS: Record<Exclude<ProductKind, "other">, SpecSectionDefinition[]> = {
  phone: [
    { key: "performanceAndStorage", title: "Cấu hình & Bộ nhớ", subtitle: "Hệ điều hành, chip và dung lượng", icon: Cpu, rows: [
      ["os", "Hệ điều hành"],
      ["cpu", "CPU"],
      ["cpuSpeed", "Tốc độ CPU"],
      ["gpu", "GPU"],
      ["ram", "RAM"],
      ["internalStorage", "Bộ nhớ trong"],
      ["usableStorage", "Bộ nhớ khả dụng"],
      ["contactsStorage", "Lưu danh bạ"],
    ] },
    { key: "cameraAndScreen", title: "Camera & Màn hình", subtitle: "Hiển thị và khả năng chụp ảnh", icon: Camera, rows: [
      ["rearCameraResolution", "Camera sau"],
      ["frontCameraResolution", "Camera trước"],
      ["screenTechnology", "Công nghệ màn hình"],
      ["screenResolution", "Độ phân giải"],
      ["screenSize", "Kích thước màn hình"],
      ["refreshRate", "Tần số quét"],
      ["maxBrightness", "Độ sáng tối đa"],
      ["touchScreenGlass", "Mặt kính"],
      ["rearCameraFeatures", "Tính năng camera sau"],
      ["rearVideoRecording", "Quay phim camera sau"],
      ["frontCameraFeatures", "Tính năng camera trước"],
    ] },
    { key: "batteryAndCharge", title: "Pin & Sạc", subtitle: "Dung lượng pin và công nghệ sạc", icon: BatteryCharging, rows: [
      ["batteryLife", "Dung lượng pin"],
      ["batteryType", "Loại pin"],
      ["maxChargingPower", "Công suất sạc tối đa"],
      ["batteryFeatures", "Công nghệ pin"],
    ] },
    { key: "utilities", title: "Tiện ích", subtitle: "Bảo mật và tính năng bổ sung", icon: Shield, rows: [
      ["advancedSecurity", "Bảo mật nâng cao"],
      ["waterResistance", "Chống nước"],
      ["specialFeatures", "Tính năng đặc biệt"],
      ["audioRecording", "Ghi âm"],
      ["supportedVideoFormats", "Định dạng video"],
      ["supportedAudioFormats", "Định dạng âm thanh"],
    ] },
    { key: "connectivity", title: "Kết nối", subtitle: "Mạng di động và cổng kết nối", icon: Wifi, rows: [
      ["mobileNetwork", "Mạng di động"],
      ["simType", "SIM"],
      ["bluetooth", "Bluetooth"],
      ["connectorPort", "Cổng kết nối"],
      ["headphoneJack", "Jack tai nghe"],
      ["otherConnectivity", "Kết nối khác"],
      ["wifi", "Wi-Fi"],
      ["gps", "GPS"],
    ] },
    { key: "designAndMaterials", title: "Thiết kế & Chất liệu", subtitle: "Ngoại hình và thông tin sản phẩm", icon: Smartphone, rows: [
      ["designType", "Kiểu thiết kế"],
      ["materials", "Chất liệu"],
      ["dimensions", "Kích thước"],
      ["weight", "Trọng lượng"],
      ["releaseDate", "Ngày ra mắt"],
    ] },
  ],
  laptop: [
    { key: "processor", title: "Bộ xử lý", subtitle: "Thông tin CPU và hiệu năng", icon: Cpu, rows: [
      ["cpuTechnology", "Công nghệ CPU"],
      ["cpuCores", "Số nhân"],
      ["cpuThreads", "Số luồng"],
      ["cpuSpeed", "Tốc độ CPU"],
    ] },
    { key: "graphics", title: "Đồ họa GPU", subtitle: "Card đồ họa tích hợp hoặc rời", icon: Monitor, rows: [
      ["graphicsCard", "Card màn hình"],
    ] },
    { key: "memoryAndStorage", title: "Bộ nhớ RAM - Ổ cứng", subtitle: "Dung lượng và khả năng nâng cấp", icon: MemoryStick, rows: [
      ["ram", "RAM"],
      ["ramType", "Loại RAM"],
      ["ramBusSpeed", "Tốc độ Bus RAM"],
      ["maxRamCapacity", "Hỗ trợ RAM tối đa"],
      ["storage", "Ổ cứng"],
    ] },
    { key: "display", title: "Màn hình", subtitle: "Kích thước, độ phân giải và hiển thị", icon: Laptop, rows: [
      ["screenSize", "Kích thước màn hình"],
      ["resolution", "Độ phân giải"],
      ["panelType", "Tấm nền"],
      ["refreshRate", "Tần số quét"],
      ["colorCoverage", "Độ phủ màu"],
      ["screenTechnology", "Công nghệ màn hình"],
    ] },
    { key: "connectivityAndExpansion", title: "Cổng kết nối - Tính năng mở rộng", subtitle: "Cổng giao tiếp và tiện ích", icon: Cable, rows: [
      ["ports", "Cổng giao tiếp"],
      ["wirelessConnectivity", "Kết nối không dây"],
      ["memoryCardSlot", "Khe đọc thẻ nhớ"],
      ["webcam", "Webcam"],
      ["keyboardBacklight", "Đèn bàn phím"],
      ["security", "Bảo mật"],
      ["audioTechnology", "Công nghệ âm thanh"],
      ["cooling", "Hệ thống tản nhiệt"],
    ] },
    { key: "dimensionsAndBattery", title: "Kích thước - Khối lượng - Pin", subtitle: "Thiết kế, pin và hệ điều hành", icon: BatteryCharging, rows: [
      ["battery", "Pin"],
      ["operatingSystem", "Hệ điều hành"],
      ["releaseYear", "Năm ra mắt"],
      ["dimensions", "Kích thước"],
      ["weight", "Trọng lượng"],
      ["material", "Chất liệu"],
    ] },
  ],
  tablet: [
    { key: "screen", title: "Màn hình", subtitle: "Kích thước và công nghệ hiển thị", icon: Monitor, rows: [
      ["screenTechnology", "Công nghệ màn hình"],
      ["screenSize", "Kích thước màn hình"],
    ] },
    { key: "operatingSystemAndCpu", title: "Hệ điều hành và CPU", subtitle: "Nền tảng xử lý và đồ họa", icon: Cpu, rows: [
      ["operatingSystem", "Hệ điều hành"],
      ["cpu", "CPU"],
      ["cpuSpeed", "Tốc độ CPU"],
      ["gpu", "GPU"],
    ] },
    { key: "memoryAndStorage", title: "Bộ nhớ và lưu trữ", subtitle: "Dung lượng và khả năng mở rộng", icon: MemoryStick, rows: [
      ["randomAccessMemory", "RAM"],
      ["storage", "Bộ nhớ trong"],
      ["usableStorage", "Dung lượng khả dụng"],
      ["externalMemoryCard", "Thẻ nhớ ngoài"],
    ] },
    { key: "rearCamera", title: "Camera sau", subtitle: "Chụp ảnh và quay video", icon: Camera, rows: [
      ["rearCameraResolution", "Độ phân giải"],
      ["rearVideoRecording", "Quay video"],
      ["rearCameraFeatures", "Tính năng camera"],
      ["rearFlash", "Đèn flash"],
    ] },
    { key: "frontCamera", title: "Camera trước", subtitle: "Camera selfie và gọi video", icon: Camera, rows: [
      ["frontCameraResolution", "Độ phân giải"],
      ["frontCameraFeatures", "Tính năng camera"],
    ] },
    { key: "batteryAndCharge", title: "Pin và sạc", subtitle: "Dung lượng pin và công nghệ sạc", icon: BatteryCharging, rows: [
      ["batteryCapacity", "Dung lượng pin"],
      ["batteryType", "Loại pin"],
      ["batteryTechnology", "Công nghệ pin"],
      ["maxChargingPower", "Công suất sạc tối đa"],
      ["chargerIncluded", "Củ sạc đi kèm"],
    ] },
    { key: "connectivity", title: "Kết nối", subtitle: "Mạng di động và cổng giao tiếp", icon: Cable, rows: [
      ["mobileNetwork", "Mạng di động"],
      ["simType", "Loại SIM"],
      ["voiceCallSupport", "Hỗ trợ nghe gọi"],
      ["wifi", "Wi-Fi"],
      ["gps", "Định vị GPS"],
      ["bluetooth", "Bluetooth"],
      ["connectorPort", "Cổng kết nối"],
      ["headphoneJack", "Jack tai nghe"],
      ["otherConnectivity", "Kết nối khác"],
    ] },
    { key: "utilities", title: "Tiện ích", subtitle: "Tính năng bổ sung", icon: Laptop, rows: [
      ["specialFeatures", "Tính năng đặc biệt"],
      ["waterResistance", "Kháng nước, bụi"],
      ["audioRecording", "Ghi âm"],
      ["radio", "Radio"],
    ] },
    { key: "designAndMaterials", title: "Thiết kế và chất liệu", subtitle: "Kích thước, khối lượng và thời điểm ra mắt", icon: Laptop, rows: [
      ["materials", "Chất liệu"],
      ["dimensions", "Kích thước"],
      ["weight", "Khối lượng"],
      ["releaseDate", "Thời điểm ra mắt"],
    ] },
  ],
};

type EditRule = "string" | "strings" | "integer" | "boolean" | "stringOrStrings";
type GroupRules = Record<string, EditRule>;
const editStrings = (...fields: string[]): GroupRules => Object.fromEntries(fields.map((field) => [field, "string" as const]));
const editArrays = (...fields: string[]): GroupRules => Object.fromEntries(fields.map((field) => [field, "strings" as const]));
// Đồng bộ whitelist và kiểu dữ liệu với product_update.validation.ts.
const EDIT_COMMON = {
  specifications: editStrings('chip', 'ram', 'storage', 'rearCamera', 'frontCamera', 'battery'),
  connectivity: {
    ...editStrings('mobileNetwork', 'simType', 'voiceCallSupport', 'bluetooth', 'connectorPort', 'headphoneJack', 'otherConnectivity'),
    ...editArrays('wifi', 'gps'),
  },
  designAndMaterials: editStrings('designType', 'materials', 'dimensions', 'weight', 'releaseDate'),
};
const EDIT_SPEC_RULES: Record<Exclude<ProductKind, "other">, Partial<Record<SpecGroup, GroupRules>>> = {
  phone: {
    ...EDIT_COMMON,
    performanceAndStorage: editStrings('os', 'cpu', 'cpuSpeed', 'gpu', 'ram', 'internalStorage', 'usableStorage', 'contactsStorage'),
    cameraAndScreen: {
      ...editStrings('rearCameraResolution', 'frontCameraResolution', 'screenTechnology', 'screenResolution', 'screenSize', 'refreshRate', 'maxBrightness', 'touchScreenGlass'),
      ...editArrays('rearVideoRecording', 'rearCameraFeatures', 'frontCameraFeatures'),
      rearFlashlight: 'boolean',
    },
    batteryAndCharge: { ...editStrings('batteryType', 'maxChargingPower', 'batteryLife'), ...editArrays('batteryFeatures') },
    utilities: {
      ...editStrings('waterResistance', 'advancedSecurity'),
      ...editArrays('supportedVideoFormats', 'supportedAudioFormats', 'specialFeatures'),
      audioRecording: 'stringOrStrings',
    },
  },
  laptop: {
    specifications: EDIT_COMMON.specifications,
    processor: { ...editStrings('cpuTechnology', 'cpuSpeed'), cpuCores: 'integer', cpuThreads: 'integer' },
    graphics: editStrings('graphicsCard'),
    memoryAndStorage: editStrings('ram', 'ramType', 'ramBusSpeed', 'maxRamCapacity', 'storage'),
    display: { ...editStrings('screenSize', 'resolution', 'panelType', 'refreshRate', 'colorCoverage'), ...editArrays('screenTechnology') },
    connectivityAndExpansion: {
      ...editStrings('memoryCardSlot', 'webcam', 'keyboardBacklight', 'security', 'cooling'),
      ...editArrays('ports', 'wirelessConnectivity', 'audioTechnology'),
    },
    dimensionsAndBattery: {
      ...editStrings('battery', 'operatingSystem', 'dimensions', 'weight', 'material'), releaseYear: 'integer',
    },
  },
  tablet: {
    ...EDIT_COMMON,
    screen: editStrings('screenTechnology', 'screenSize'),
    operatingSystemAndCpu: editStrings('operatingSystem', 'cpu', 'cpuSpeed', 'gpu'),
    memoryAndStorage: editStrings('randomAccessMemory', 'usableStorage', 'externalMemoryCard', 'storage'),
    rearCamera: editArrays('rearVideoRecording', 'rearCameraFeatures'),
    frontCamera: editStrings('frontCameraFeatures'),
    batteryAndCharge: editStrings('batteryType', 'maxChargingPower', 'batteryCapacity', 'batteryTechnology', 'chargerIncluded'),
    utilities: { ...editStrings('waterResistance', 'radio'), ...editArrays('specialFeatures'), audioRecording: 'stringOrStrings' },
  },
};

type EditableKind = Exclude<ProductKind, "other">;
type SummaryField = "screenTech" | "screenSize" | "ram" | "ssd";
type SpecInput = { text: string; mode: Exclude<EditRule, "stringOrStrings"> };
type EditSpecField = { group: SpecGroup; field: string; label: string; rule: EditRule };
type EditSpecSection = { key: SpecGroup; title: string; icon: typeof Settings2; fields: EditSpecField[] };
const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024;
const PRODUCT_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const SUMMARY_FIELDS: Record<EditableKind, SummaryField[]> = { phone: ["screenTech", "screenSize"], laptop: ["ram", "ssd"], tablet: ["screenTech", "screenSize"] };
const EDIT_LABEL_CLASS = "mb-1.5 block text-sm font-medium text-slate-700";
const TEXTAREA_CLASS = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";

function getEditableSections(kind: EditableKind): EditSpecSection[] {
  const rules = EDIT_SPEC_RULES[kind];
  const definitions = CATEGORY_SPEC_SECTIONS[kind];
  const ordered = [...definitions.map((section) => section.key), ...SPEC_GROUPS.map(([key]) => key)];
  return [...new Set(ordered)].flatMap((key) => {
    const fields = rules[key];
    if (!fields) return [];
    const definition = definitions.find((item) => item.key === key);
    const keys = [...new Set([...(definition?.rows.map(([field]) => field) ?? []), ...Object.keys(fields)])];
    return [{ key, title: definition?.title ?? SPEC_GROUPS.find(([group]) => group === key)?.[1] ?? key, icon: definition?.icon ?? Settings2,
      fields: keys.filter((field) => Object.prototype.hasOwnProperty.call(fields, field)).map((field) => ({ group: key, field, label: definition?.rows.find(([name]) => name === field)?.[1] ?? specLabel(field), rule: fields[field] })) }];
  });
}

function initialSpecInput(value: unknown, rule: EditRule): SpecInput {
  const mode = rule === "stringOrStrings" ? (Array.isArray(value) ? "strings" : "string") : rule;
  const text = value == null ? "" : Array.isArray(value) ? value.join("\n") : String(value);
  return { mode, text };
}

function parseEditSpec(input: SpecInput, label: string): SpecificationPayloadValue {
  const value = input.text.trim();
  if (!value) return null; // Backend $unset chỉ đối với trường tùy chọn đã chỉnh sửa.
  if (input.mode === "boolean") {
    if (value === "true" || value === "false") return value === "true";
    throw new Error(`${label}: vui lòng chọn Có hoặc Không.`);
  }
  if (input.mode === "integer") return parseNonnegativeInteger(value, label);
  if (input.mode === "strings") {
    const items = input.text.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    if (items.length > 200 || items.some((item) => item.length > 2000)) throw new Error(`${label}: tối đa 200 dòng, mỗi dòng không quá 2.000 ký tự.`);
    return items;
  }
  if (value.length > 2000) throw new Error(`${label}: tối đa 2.000 ký tự.`);
  return value;
}

function parseNonnegativeInteger(value: string, label: string): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 0) throw new Error(`${label} phải là số nguyên không âm hợp lệ.`);
  return number;
}

function ImagePicker({ label, multiple = false, disabled, onFiles, compact = false }: { label: string; multiple?: boolean; disabled?: boolean; onFiles: (files: File[]) => void; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return <>
    <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" multiple={multiple} disabled={disabled} className="hidden" onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; if (files.length) onFiles(files); }} />
    <button type="button" disabled={disabled} onClick={() => ref.current?.click()} className={compact ? "product-ui-button inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 disabled:opacity-50" : `${BUTTON_CLASS} border-dashed border-blue-300 text-blue-700 hover:bg-blue-50`}><UploadCloud className="h-4 w-4" />{label}</button>
  </>;
}

function EditSpecInput({ field, input, onChange }: { field: EditSpecField; input: SpecInput; onChange: (value: SpecInput) => void }) {
  const label = `${field.label}`;
  const id = `edit-spec-${field.group}-${field.field}`;
  return <div className="min-w-0">
    <label className={EDIT_LABEL_CLASS} htmlFor={id}>{label}</label>
    {field.rule === "stringOrStrings" && <select aria-label={`Kiểu dữ liệu ${label}`} className={`${INPUT_CLASS} mb-2`} value={input.mode} onChange={(event) => onChange({ ...input, mode: event.target.value === "strings" ? "strings" : "string" })}><option value="string">Văn bản</option><option value="strings">Danh sách (mỗi dòng một giá trị)</option></select>}
    {input.mode === "boolean" ? <select id={id} value={input.text} onChange={(event) => onChange({ ...input, text: event.target.value })} className={INPUT_CLASS}><option value="">Chưa có thông tin</option><option value="true">Có</option><option value="false">Không</option></select> :
      input.mode === "integer" ? <input id={id} type="text" inputMode="numeric" value={input.text} onChange={(event) => onChange({ ...input, text: event.target.value })} placeholder="Nhập số nguyên" className={INPUT_CLASS} /> :
      <textarea id={id} rows={input.mode === "strings" ? 4 : 2} value={input.text} onChange={(event) => onChange({ ...input, text: event.target.value })} placeholder={input.mode === "strings" ? "Mỗi dòng một giá trị" : "Chưa có thông tin"} className={TEXTAREA_CLASS} />}
    {input.mode === "strings" && <p className="mt-1 text-xs text-slate-500">Mỗi dòng tương ứng với một giá trị.</p>}
  </div>;
}

function ProductToast({ message, onClose, error = false, insideDialog = false }: { message: string; onClose: () => void; error?: boolean; insideDialog?: boolean }) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => { const timer = window.setTimeout(() => closeRef.current(), 4500); return () => window.clearTimeout(timer); }, [message]);
  const ToastIcon = error ? AlertCircle : CheckCircle2;
  return <div role={error ? "alert" : "status"} className={`${insideDialog ? "absolute" : "fixed"} right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-xl border bg-white p-4 shadow-xl ${error ? "border-red-200" : "border-emerald-200"}`}><ToastIcon className={`mt-0.5 h-5 w-5 shrink-0 ${error ? "text-red-600" : "text-emerald-600"}`} /><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{error ? "Không thể lưu" : "Thành công"}</p><p className="mt-1 break-words text-sm text-slate-600">{message}</p></div><button type="button" aria-label="Đóng thông báo" onClick={onClose} className="relative grid h-8 w-8 shrink-0 place-items-center text-slate-500 hover:text-slate-900"><svg className="pointer-events-none absolute inset-0 h-8 w-8 -rotate-90" viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="15" stroke="currentColor" opacity=".16" strokeWidth="2"/><circle cx="18" cy="18" r="15" pathLength="100" stroke="currentColor" strokeWidth="2" strokeDasharray="100" className="product-toast-progress" /></svg><X className="h-4 w-4" /></button></div>;
}

// ============================================================
// 2. CREATE PRODUCT - DRAFT & VALIDATION
// ============================================================
type VariantDraft = { key: number; sku: string; slug: string; color: string; colorSlug: string; storage: string; ram: string; ssd: string; price: string; images: File[] };
type Draft = { name: string; slug: string; categoryId: string; brandId: string; image: File | null; summary: Record<SummaryField, string>; specs: Partial<Record<string, SpecInput>>; variants: VariantDraft[] };
function blankVariant(key: number): VariantDraft {
  return { key, sku: "", slug: "", color: "", colorSlug: "", storage: "", ram: "", ssd: "", price: "", images: [] };
}
function blankDraft(): Draft {
  return { name: "", slug: "", categoryId: "", brandId: "", image: null, summary: { screenTech: "", screenSize: "", ram: "", ssd: "" }, specs: {}, variants: [blankVariant(0)] };
}
function categoryKind(category?: CategoryOption): ProductKind {
  if (!category) return "other";
  if (category.slug === "dien-thoai-di-dong") return "phone";
  if (category.slug === "may-tinh-xach-tay") return "laptop";
  if (category.slug === "may-tinh-bang") return "tablet";
  return category.id === "1" ? "phone" : category.id === "2" ? "laptop" : category.id === "3" ? "tablet" : "other";
}
function slugify(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function variantIdentifiers(draft: Draft, variant: VariantDraft, kind: EditableKind) {
  const colorSlug = variant.colorSlug.trim() || slugify(variant.color);
  const productSlug = draft.slug.trim() || slugify(draft.name);
  const parts = [productSlug, ...(kind === "laptop" ? [slugify(variant.ram), slugify(variant.ssd)] : [slugify(variant.storage)]), colorSlug];
  const generated = parts.filter(Boolean).join("-");
  return { colorSlug, slug: variant.slug.trim() || generated, sku: variant.sku.trim() || generated.toUpperCase() };
}
function requiredText(value: string, label: string, max = 250) {
  const text = value.trim();
  if (!text || text.length > max) throw new Error(`${label}: nhập từ 1 đến ${max} ký tự.`);
  return text;
}
function requiredSlug(value: string, label: string) {
  const text = requiredText(value, label);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(text)) throw new Error(`${label} chỉ gồm chữ thường, số và dấu gạch ngang.`);
  return text;
}
function validateFile(file: File) {
  if (!PRODUCT_IMAGE_MIMES.has(file.type) || !file.size || file.size > MAX_PRODUCT_IMAGE_SIZE) throw new Error(`Ảnh ${file.name} không hợp lệ. Chọn PNG, JPEG hoặc WebP, tối đa 5 MB.`);
}
// Kiểm tra toàn bộ dữ liệu trước khi upload. File thật được thay bằng tên ảnh ở bước tiếp theo.
function buildCreatePlan(draft: Draft, categories: CategoryOption[], brands: BrandOption[]) {
  const kind = categoryKind(categories.find((item) => item.id === draft.categoryId));
  if (kind === "other") throw new Error("Vui lòng chọn danh mục được hỗ trợ.");
  if (!brands.some((brand) => brand.id === draft.brandId && brand.categoryId.includes(draft.categoryId))) throw new Error("Vui lòng chọn thương hiệu thuộc danh mục.");
  const name = requiredText(draft.name, "Tên sản phẩm");
  const slug = requiredSlug(draft.slug.trim() || slugify(name), "Slug sản phẩm");
  if (!draft.image) throw new Error("Vui lòng chọn ảnh đại diện.");
  validateFile(draft.image);
  if (!draft.variants.length || draft.variants.length > 200) throw new Error("Sản phẩm cần từ 1 đến 200 biến thể.");
  const skus = new Set<string>(); const slugs = new Set<string>();
  const variants = draft.variants.map((variant, index) => {
    const label = `Biến thể ${index + 1}`;
    const ids = variantIdentifiers(draft, variant, kind);
    const sku = requiredText(ids.sku, `${label} · SKU`, 200);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(sku)) throw new Error(`${label}: SKU không hợp lệ.`);
    const variantSlug = requiredSlug(ids.slug, `${label} · Slug`);
    if (skus.has(sku) || slugs.has(variantSlug)) throw new Error(`${label}: SKU hoặc slug bị trùng.`);
    skus.add(sku); slugs.add(variantSlug);
    if (!variant.images.length || variant.images.length > 20) throw new Error(`${label} cần từ 1 đến 20 ảnh.`);
    variant.images.forEach(validateFile);
    const data: CreateProductVariantPayload = {
      sku, slug: variantSlug, color: requiredText(variant.color, `${label} · Màu sắc`), colorSlug: requiredSlug(ids.colorSlug, `${label} · Slug màu`), price: parseNonnegativeInteger(variant.price.trim(), `${label} · Giá bán`), images: [],
      ...(kind === "laptop" ? { ram: requiredText(variant.ram, `${label} · RAM`), ssd: requiredText(variant.ssd, `${label} · SSD`) } : { storage: requiredText(variant.storage, `${label} · Dung lượng`) }),
    };
    return { data, files: variant.images };
  });
  const payload: CreateProductPayload = { name, slug, categoryId: draft.categoryId, brandId: draft.brandId, image: "", variants: [] };
  for (const field of SUMMARY_FIELDS[kind]) {
    const value = draft.summary[field].trim();
    if (value) payload[field] = requiredText(value, specLabel(field));
  }
  for (const section of getEditableSections(kind)) {
    for (const field of section.fields) {
      const input = draft.specs[`${field.group}.${field.field}`];
      if (!input) continue;
      const value = parseEditSpec(input, `${section.title} · ${field.label}`);
      if (value === null) continue;
      const group = payload[field.group] ?? {};
      group[field.field] = value;
      payload[field.group] = group;
    }
  }
  return { payload, cover: draft.image, variants };
}

// ============================================================
// 3. SHARED CREATE COMPONENTS
// ============================================================
function Field({ label, value, onChange, placeholder, numeric = false, required = false, maxLength = 250 }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; numeric?: boolean; required?: boolean; maxLength?: number }) {
  return <label className="block min-w-0"><span className={EDIT_LABEL_CLASS}>{label}{required && <span className="ml-1 text-red-500">*</span>}</span><input className={INPUT_CLASS} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} inputMode={numeric ? "numeric" : "text"} maxLength={maxLength} /></label>;
}
function Section({ icon: Icon, title, subtitle, children }: { icon: typeof Package; title: string; subtitle: string; children: ReactNode }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><header className="flex items-center gap-3 border-b border-slate-100 p-5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><Icon className="h-5 w-5" /></span><div><h2 className="font-semibold text-slate-900">{title}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p></div></header><div className="p-5">{children}</div></section>;
}
function LocalPreview({ file, className = "h-24" }: { file: File; className?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]);
  return <div className={`flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2 ${className}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {url ? <img src={url} alt={file.name} className="h-full w-full object-contain" /> : <Package className="h-7 w-7 text-slate-300" />}
  </div>;
}
function CreateSpecs({ kind, values, onChange }: { kind: EditableKind; values: Draft["specs"]; onChange: (key: string, value: SpecInput) => void }) {
  const sections = getEditableSections(kind);
  const [open, setOpen] = useState<SpecGroup[]>(sections.length ? [sections[0].key] : []);
  return <div className="space-y-3"><div className="flex flex-wrap justify-end gap-2"><button type="button" className={BUTTON_CLASS} onClick={() => setOpen(sections.map((s) => s.key))}>Mở tất cả</button><button type="button" className={BUTTON_CLASS} onClick={() => setOpen([])}>Thu gọn</button></div><div className="grid items-start gap-3 lg:grid-cols-2">{sections.map((section) => {
    const Icon = section.icon; const expanded = open.includes(section.key);
    return <section key={section.key} className="overflow-hidden rounded-xl border border-slate-200"><button type="button" aria-expanded={expanded} aria-controls={`create-spec-${section.key}`} onClick={() => setOpen((old) => old.includes(section.key) ? old.filter((k) => k !== section.key) : [...old, section.key])} className={`flex w-full items-center gap-3 p-4 text-left ${expanded ? "bg-blue-50/70" : "hover:bg-slate-50"}`}><Icon className="h-5 w-5 shrink-0 text-blue-600"/><span className="flex-1 text-sm font-semibold">{section.title}</span><ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${expanded ? "rotate-180" : ""}`} /></button><div id={`create-spec-${section.key}`} hidden={!expanded} className="space-y-4 border-t border-slate-100 p-4">{section.fields.map((field) => { const key = `${field.group}.${field.field}`; return <EditSpecInput key={key} field={field} input={values[key] ?? initialSpecInput(undefined, field.rule)} onChange={(value) => onChange(key, value)} />; })}</div></section>;
  })}</div></div>;
}

// ============================================================
// 4. MAIN PAGE
// ============================================================
export default function CreateProductPage() {
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [options, setOptions] = useState<{ categories: CategoryOption[]; brands: BrandOption[] } | null>(null);
  const [optionError, setOptionError] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ key: number; message: string; error: boolean } | null>(null);
  const [created, setCreated] = useState("");
  const sequence = useRef(1);
  const busyRef = useRef(false);
  // Tái sử dụng tên ảnh nếu upload thành công nhưng POST tạo sản phẩm thất bại.
  const uploaded = useRef(new WeakMap<File, string>());
  const kind = categoryKind(options?.categories.find((item) => item.id === draft.categoryId));
  const categories = options?.categories.filter((item) => categoryKind(item) !== "other") ?? [];
  const brands = options?.brands.filter((item) => item.categoryId.includes(draft.categoryId)) ?? [];
  const dirty = Boolean(draft.name || draft.slug || draft.categoryId || draft.brandId || draft.image || Object.values(draft.summary).some(Boolean) || Object.keys(draft.specs).length || draft.variants.length > 1 || draft.variants.some((v) => v.sku || v.slug || v.color || v.colorSlug || v.storage || v.ram || v.ssd || v.price || v.images.length));
  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [c, b] = await Promise.all([adminProductService.getCategoryList(), adminProductService.getBrandList()]);
        if (c?.success !== true || b?.success !== true || !Array.isArray(c.data) || !Array.isArray(b.data) || !b.data.every((item: BrandOption) => Array.isArray(item.categoryId))) throw new Error("Dữ liệu danh mục hoặc thương hiệu không hợp lệ.");
        if (!ignore) setOptions({ categories: (c.data as CategoryOption[]).slice().sort((a, b) => a.name.localeCompare(b.name, "vi")), brands: (b.data as BrandOption[]).slice().sort((a, b) => a.name.localeCompare(b.name, "vi")) });
      } catch (err) { if (!ignore) setOptionError(getErrorMessage(err, "Không thể tải danh mục và thương hiệu.")); }
    }
    void load(); return () => { ignore = true; };
  }, [reload]);
  useEffect(() => {
    if (!dirty || created) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, created]);
  function notify(message: string, isError: boolean) { setToast({ key: sequence.current++, message, error: isError }); }
  function fail(err: unknown) { const message = getErrorMessage(err, "Không thể thêm sản phẩm."); setError(message); notify(message, true); }
  function setField<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft((old) => ({ ...old, [key]: value })); }
  function editVariant(key: number, value: Partial<VariantDraft>) { setDraft((old) => ({ ...old, variants: old.variants.map((v) => v.key === key ? { ...v, ...value } : v) })); }
  function changeCategory(categoryId: string) {
    if (categoryId === draft.categoryId) return;
    const hasCategoryData = Object.keys(draft.specs).length || Object.values(draft.summary).some(Boolean) || draft.variants.length > 1 || draft.variants.some((v) => v.sku || v.slug || v.color || v.colorSlug || v.storage || v.ram || v.ssd || v.price || v.images.length);
    if (hasCategoryData && !window.confirm("Đổi danh mục sẽ đặt lại biến thể và thông số kỹ thuật. Tiếp tục?")) return;
    setDraft((old) => ({ ...old, categoryId, brandId: "", summary: blankDraft().summary, specs: {}, variants: [blankVariant(sequence.current++)] }));
  }
  function pickCover(files: File[]) { try { validateFile(files[0]); setField("image", files[0]); } catch (err) { fail(err); } }
  function pickVariant(variant: VariantDraft, files: File[], replace?: number) {
    try { files.forEach(validateFile); const images = replace === undefined ? [...variant.images, ...files] : variant.images.map((file, i) => i === replace ? files[0] : file); if (images.length > 20) throw new Error("Mỗi biến thể chỉ được tối đa 20 ảnh."); editVariant(variant.key, { images }); } catch (err) { fail(err); }
  }
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || created || !options) return;
    setError("");
    try {
      const plan = buildCreatePlan(draft, options.categories, options.brands);
      busyRef.current = true; setBusy(true);
      const files = [...new Set([plan.cover, ...plan.variants.flatMap((v) => v.files)])];
      let done = 0;
      for (const file of files) {
        setProgress(`Đang xử lý hình ảnh ${done + 1}/${files.length}...`);
        if (!uploaded.current.has(file)) {
          const response = await adminProductService.uploadNewProductImage(file);
          const name = response?.data?.fileName;
          if (response?.success !== true || typeof name !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}\.(webp|png|jpe?g|gif|avif)$/i.test(name)) throw new Error(response?.message || "Upload ảnh thất bại.");
          uploaded.current.set(file, name);
        }
        done++;
      }
      plan.payload.image = uploaded.current.get(plan.cover)!;
      plan.payload.variants = plan.variants.map(({ data, files }) => ({ ...data, images: [...new Set(files.map((file) => uploaded.current.get(file)!))] }));
      setProgress("Đang thêm sản phẩm...");
      const response = await adminProductService.createProduct(plan.payload);
      if (response?.success !== true) throw new Error(response?.message || "Không thể thêm sản phẩm.");
      setCreated(plan.payload.name); setDraft(blankDraft()); uploaded.current = new WeakMap(); notify(response.message || "Thêm sản phẩm thành công.", false);
    } catch (err) { fail(err); }
    finally { busyRef.current = false; setBusy(false); setProgress(""); }
  }
  return <main className="min-h-screen bg-slate-50 p-4 text-slate-900 md:p-6">
    <div className="mx-auto max-w-[1400px] space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold tracking-tight">Thêm sản phẩm mới</h1><p className="mt-1 text-sm text-slate-500">Nhập thông tin sản phẩm, biến thể và hình ảnh.</p></div><Link href={LIST_URL} aria-disabled={busy} onClick={(event) => { if (busyRef.current || (dirty && !created && !window.confirm("Quay lại và bỏ thay đổi chưa lưu?"))) event.preventDefault(); }} className={BUTTON_CLASS}><ArrowLeft className="h-4 w-4"/> Quay lại danh sách</Link></header>
      {created ? <section className="rounded-2xl border border-emerald-200 bg-white p-10 text-center shadow-sm"><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600"/><h2 className="mt-4 text-xl font-semibold">Thêm sản phẩm thành công</h2><p className="mt-2 text-sm text-slate-600">{created}</p><div className="mt-6 flex flex-wrap justify-center gap-2"><Link href={LIST_URL} className={BUTTON_CLASS}>Về danh sách</Link><button type="button" className={PRIMARY_CLASS} onClick={() => { setCreated(""); setToast(null); setError(""); }}>Thêm sản phẩm khác</button></div></section> : !options ? <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center">{optionError ? <><AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-500"/><p className="mb-4 text-sm text-slate-600">{optionError}</p><button type="button" className={PRIMARY_CLASS} onClick={() => { setOptionError(""); setReload((old) => old + 1); }}>Thử lại</button></> : <div role="status" className="flex items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="h-6 w-6 animate-spin text-blue-600"/>Đang tải danh mục và thương hiệu...</div>}</section> : <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <fieldset disabled={busy} className="min-w-0 space-y-5 disabled:opacity-70">
          <Section icon={Info} title="Thông tin chung" subtitle="Các trường có dấu * là bắt buộc.">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div className="space-y-3"><p className={EDIT_LABEL_CLASS}>Ảnh đại diện <span className="text-red-500">*</span></p>{draft.image ? <LocalPreview file={draft.image} className="h-56"/> : <div className="grid h-56 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400"><div className="text-center"><UploadCloud className="mx-auto mb-2 h-8 w-8"/><p className="text-sm">Chưa chọn ảnh</p></div></div>}<div className="flex flex-wrap gap-2"><ImagePicker label={draft.image ? "Thay ảnh" : "Chọn ảnh"} onFiles={pickCover}/>{draft.image && <button type="button" className={BUTTON_CLASS} onClick={() => setField("image", null)}><Trash2 className="h-4 w-4 text-red-500"/>Xóa</button>}</div><p className="text-xs text-slate-500">PNG, JPEG, WebP · Tối đa 5 MB/ảnh</p></div>
              <div className="space-y-4"><Field label="Tên sản phẩm" required value={draft.name} onChange={(value) => setField("name", value)} placeholder="Nhập tên sản phẩm"/><Field label="Slug sản phẩm (tự sinh nếu để trống)" value={draft.slug} onChange={(value) => setField("slug", value)} placeholder={slugify(draft.name) || "ten-san-pham"}/><div className="grid gap-4 sm:grid-cols-2"><label className="block"><span className={EDIT_LABEL_CLASS}>Danh mục <span className="text-red-500">*</span></span><select className={INPUT_CLASS} value={draft.categoryId} onChange={(e) => changeCategory(e.target.value)}><option value="">Chọn danh mục</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="block"><span className={EDIT_LABEL_CLASS}>Thương hiệu <span className="text-red-500">*</span></span><select className={INPUT_CLASS} disabled={!draft.categoryId || !brands.length} value={draft.brandId} onChange={(e) => setField("brandId", e.target.value)}><option value="">{draft.categoryId && !brands.length ? "Chưa có thương hiệu" : "Chọn thương hiệu"}</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label></div>{kind !== "other" && <div className="grid gap-4 sm:grid-cols-2">{SUMMARY_FIELDS[kind].map((key) => <Field key={key} label={specLabel(key)} value={draft.summary[key]} onChange={(value) => setDraft((old) => ({ ...old, summary: { ...old.summary, [key]: value } }))}/>)}</div>}</div>
            </div>
          </Section>
          <Section icon={Layers3} title="Biến thể sản phẩm" subtitle="Mỗi biến thể có SKU, màu sắc, cấu hình, giá bán và hình ảnh riêng.">
            {kind === "other" ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Chọn danh mục để nhập biến thể.</p> : <div className="space-y-4">{draft.variants.map((v, index) => { const ids = variantIdentifiers(draft, v, kind); return <article key={v.key} className="overflow-hidden rounded-xl border border-slate-200"><header className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3"><div><h3 className="text-sm font-semibold">Biến thể {index + 1}</h3><p className="mt-1 text-xs text-slate-500">{[v.color, kind === "laptop" ? v.ram : v.storage, kind === "laptop" ? v.ssd : ""].filter(Boolean).join(" · ") || "Nhập thông tin biến thể"}</p></div><button type="button" disabled={draft.variants.length <= 1} aria-label={`Xóa biến thể ${index + 1}`} className={`${BUTTON_CLASS} h-9 px-3 text-red-600`} onClick={() => setDraft((old) => ({ ...old, variants: old.variants.filter((item) => item.key !== v.key) }))}><Trash2 className="h-4 w-4"/> Xóa</button></header><div className="space-y-4 p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><Field label="Màu sắc" required value={v.color} onChange={(color) => editVariant(v.key, { color })}/>{kind === "laptop" ? <><Field label="RAM" required value={v.ram} onChange={(ram) => editVariant(v.key, { ram })} placeholder="16GB"/><Field label="SSD" required value={v.ssd} onChange={(ssd) => editVariant(v.key, { ssd })} placeholder="512GB"/></> : <Field label="Dung lượng lưu trữ" required value={v.storage} onChange={(storage) => editVariant(v.key, { storage })} placeholder="256GB"/>}<Field label="Giá bán (VND)" required numeric value={v.price} onChange={(price) => editVariant(v.key, { price })} placeholder="10000000" maxLength={16}/><Field label="SKU (tự sinh)" value={v.sku} onChange={(sku) => editVariant(v.key, { sku })} placeholder={ids.sku} maxLength={200}/><Field label="Slug biến thể (tự sinh)" value={v.slug} onChange={(slug) => editVariant(v.key, { slug })} placeholder={ids.slug}/><Field label="Slug màu (tự sinh)" value={v.colorSlug} onChange={(colorSlug) => editVariant(v.key, { colorSlug })} placeholder={ids.colorSlug}/></div><div className="border-t border-slate-100 pt-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className={EDIT_LABEL_CLASS}>Ảnh biến thể <span className="text-red-500">*</span> <span className="font-normal text-slate-500">({v.images.length}/20)</span></p><div className="flex flex-wrap gap-2"><ImagePicker label="Thêm ảnh" multiple disabled={v.images.length >= 20} onFiles={(files) => pickVariant(v, files)}/>{draft.image && v.images.length < 20 && !v.images.includes(draft.image) && <button type="button" className={BUTTON_CLASS} onClick={() => pickVariant(v, [draft.image!])}>Dùng ảnh đại diện</button>}</div></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{v.images.map((file, imageIndex) => <div key={imageIndex} className="min-w-0 rounded-xl border border-slate-200 p-2"><LocalPreview file={file}/><div className="mt-2 flex items-center justify-between gap-1"><ImagePicker compact label="Thay ảnh" onFiles={(files) => pickVariant(v, files, imageIndex)}/><button type="button" aria-label={`Xóa ảnh ${imageIndex + 1}`} className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={() => editVariant(v.key, { images: v.images.filter((_, i) => i !== imageIndex) })}><Trash2 className="h-4 w-4"/></button></div></div>)}</div>{!v.images.length && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Cần ít nhất một ảnh cho biến thể.</p>}</div></div></article>; })}<button type="button" disabled={draft.variants.length >= 200} onClick={() => { const key = sequence.current++; setDraft((old) => ({ ...old, variants: [...old.variants, blankVariant(key)] })); }} className={`${BUTTON_CLASS} w-full border-dashed border-blue-300 text-blue-700 hover:bg-blue-50`}><Plus className="h-4 w-4"/> Thêm biến thể</button></div>}
          </Section>
          <Section icon={Settings2} title="Thông số kỹ thuật" subtitle="Thông số chung của sản phẩm, không phụ thuộc biến thể. Các trường này có thể để trống.">{kind === "other" ? <p className="text-sm text-slate-500">Chọn danh mục để hiển thị nhóm thông số phù hợp.</p> : <CreateSpecs key={draft.categoryId} kind={kind} values={draft.specs} onChange={(key, value) => setDraft((old) => ({ ...old, specs: { ...old.specs, [key]: value } }))}/>}</Section>
        </fieldset>
        <footer className="sticky bottom-0 z-20 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">{error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0"/>{error}</p>}<div className="flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-slate-500">{busy ? progress : `${draft.variants.length} biến thể · ${draft.variants.reduce((sum, v) => sum + v.images.length, draft.image ? 1 : 0)} ảnh đã chọn`}</p><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={BUTTON_CLASS} onClick={() => { if (!dirty || window.confirm("Xóa toàn bộ thông tin vừa nhập?")) { setDraft(blankDraft()); setError(""); setToast(null); uploaded.current = new WeakMap(); } }}>Đặt lại</button><button type="submit" disabled={busy || kind === "other"} className={PRIMARY_CLASS}>{busy ? <Loader2 className="h-4 w-4 animate-spin"/> : <Save className="h-4 w-4"/>}{busy ? "Đang lưu..." : "Thêm sản phẩm"}</button></div></div></footer>
      </form>}
    </div>
    {toast && <ProductToast key={toast.key} message={toast.message} error={toast.error} onClose={() => setToast(null)}/>}
    <style>{` .product-ui-button { transition: background-color 180ms ease, transform 160ms ease; } .product-ui-button:not(:disabled):hover { transform: translateY(-1px); } .product-ui-button:not(:disabled):active { transform: scale(.97); } .product-toast-progress { stroke-dashoffset: 100; animation: product-toast-fill 4500ms linear forwards; } @keyframes product-toast-fill { to { stroke-dashoffset: 0; } } @media (prefers-reduced-motion: reduce) { .product-ui-button { transition: none; } .product-ui-button:not(:disabled):hover,.product-ui-button:not(:disabled):active { transform: none; } .product-toast-progress { animation: none; } } `}</style>
  </main>;
}
