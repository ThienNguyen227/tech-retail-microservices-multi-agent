// import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
// import { Document } from 'mongoose';

// export type ProductDocument = Product & Document;

// @Schema({ _id: false })
// export class StorageOption {
//   @Prop({ required: true })
//   storage: string;

//   @Prop()
//   slug?: string;

//   @Prop({ required: true })
//   price: number;
// }

// @Schema({ _id: false })
// export class ProductSpecifications {
//   @Prop()
//   chip?: string;

//   @Prop()
//   ram?: string;

//   @Prop()
//   storage?: string;

//   @Prop()
//   rearCamera?: string;

//   @Prop()
//   frontCamera?: string;

//   @Prop()
//   battery?: string;
// }

// @Schema({ collection: 'products' })
// export class Product {
//   @Prop({ required: true })
//   name: string;

//   @Prop({ required: true, unique: true })
//   slug: string;

//   @Prop({ required: true })
//   image: string;

//   @Prop({ required: true, type: String })
//   brandId: string;

//   @Prop({ required: true, type: String })
//   categoryId: string;

//   @Prop()
//   screenTech?: string;

//   @Prop()
//   screenSize?: string;

//   @Prop({ type: [StorageOption], default: [] })
//   storageOptions: StorageOption[];

//   @Prop({ type: ProductSpecifications, default: {} })
//   specifications: ProductSpecifications;
// }

// export const ProductSchema = SchemaFactory.createForClass(Product);

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

export type ProductDocument = Product & Document;

// ============================================================
// 1. COMMON SCHEMA CONFIGURATION
// ============================================================

const embeddedOptions = {
  _id: false,
  strict: false,
} as const;

const stringArray = () => ({
  type: [String],
  default: undefined,
});

// ============================================================
// 2. PRODUCT VARIANT SCHEMA
// ============================================================

@Schema({ _id: false })
export class ProductVariant {
  @Prop({ required: true })
  sku: string;

  @Prop({ required: true })
  slug: string;

  // PHONE / TABLET
  @Prop()
  storage?: string;

  // LAPTOP
  @Prop()
  ram?: string;

  @Prop()
  ssd?: string;

  // COMMON
  @Prop({ required: true })
  color: string;

  @Prop({ required: true })
  colorSlug: string;

  @Prop({ required: true, type: Number, min: 0 })
  price: number;

  @Prop({ required: true, type: [String], default: undefined })
  images: string[];
}

export const ProductVariantSchema =
  SchemaFactory.createForClass(ProductVariant);

// ============================================================
// 3. PRODUCT SPECIFICATIONS
// ============================================================

@Schema({ _id: false, strict: false })
export class ProductSpecifications {
  @Prop()
  chip?: string;

  @Prop()
  ram?: string;

  @Prop()
  storage?: string;

  @Prop()
  rearCamera?: string;

  @Prop()
  frontCamera?: string;

  @Prop()
  battery?: string;
}

export const ProductSpecificationsSchema =
  SchemaFactory.createForClass(ProductSpecifications);

// ============================================================
// 4. PHONE SPECIFICATIONS
// ============================================================

// 4.1. PERFORMANCE AND STORAGE

const PerformanceAndStorageSchema = new MongooseSchema(
  {
    os: String,
    cpu: String,
    cpuSpeed: String,
    gpu: String,
    ram: String,
    internalStorage: String,
    usableStorage: String,
    contactsStorage: String,
  },
  embeddedOptions,
);

// 4.2. CAMERA AND SCREEN

const CameraAndScreenSchema = new MongooseSchema(
  {
    rearCameraResolution: String,
    rearVideoRecording: stringArray(),
    rearFlashlight: Boolean,
    rearCameraFeatures: stringArray(),
    frontCameraResolution: String,
    frontCameraFeatures: stringArray(),
    screenTechnology: String,
    screenResolution: String,
    screenSize: String,
    refreshRate: String,
    maxBrightness: String,
    touchScreenGlass: String,
  },
  embeddedOptions,
);

// ============================================================
// 5. LAPTOP SPECIFICATIONS
// ============================================================

// 5.1. PROCESSOR

const ProcessorSchema = new MongooseSchema(
  {
    cpuTechnology: String,
    cpuCores: Number,
    cpuThreads: Number,
    cpuSpeed: String,
  },
  embeddedOptions,
);

// 5.2. GRAPHICS

const GraphicsSchema = new MongooseSchema(
  {
    graphicsCard: String,
  },
  embeddedOptions,
);

// 5.3. DISPLAY

const DisplaySchema = new MongooseSchema(
  {
    screenSize: String,
    resolution: String,
    panelType: String,
    refreshRate: String,
    colorCoverage: String,
    screenTechnology: stringArray(),
  },
  embeddedOptions,
);

// 5.4. CONNECTIVITY AND EXPANSION

const ConnectivityAndExpansionSchema = new MongooseSchema(
  {
    ports: stringArray(),
    wirelessConnectivity: stringArray(),
    memoryCardSlot: String,
    webcam: String,
    keyboardBacklight: String,
    security: String,
    audioTechnology: stringArray(),
    cooling: String,
  },
  embeddedOptions,
);

// 5.5. DIMENSIONS AND BATTERY

const DimensionsAndBatterySchema = new MongooseSchema(
  {
    battery: String,
    operatingSystem: String,
    releaseYear: Number,
    dimensions: String,
    weight: String,
    material: String,
  },
  embeddedOptions,
);

// ============================================================
// 6. TABLET SPECIFICATIONS
// ============================================================

// 6.1. SCREEN

const ScreenSchema = new MongooseSchema(
  {
    screenTechnology: String,
    screenSize: String,
  },
  embeddedOptions,
);

// 6.2. OPERATING SYSTEM AND CPU

const OperatingSystemAndCpuSchema = new MongooseSchema(
  {
    operatingSystem: String,
    cpu: String,
    cpuSpeed: String,
    gpu: String,
  },
  embeddedOptions,
);

// 6.3. REAR CAMERA

const RearCameraSchema = new MongooseSchema(
  {
    rearVideoRecording: stringArray(),
    rearCameraFeatures: stringArray(),
  },
  embeddedOptions,
);

// 6.4. FRONT CAMERA

const FrontCameraSchema = new MongooseSchema(
  {
    frontCameraFeatures: String,
  },
  embeddedOptions,
);

// ============================================================
// 7. SHARED SPECIFICATIONS
// ============================================================

// 7.1. MEMORY AND STORAGE (LAPTOP / TABLET)

const MemoryAndStorageSchema = new MongooseSchema(
  {
    // LAPTOP
    ram: String,
    ramType: String,
    ramBusSpeed: String,
    maxRamCapacity: String,
    storage: String,

    // TABLET
    randomAccessMemory: String,
    usableStorage: String,
    externalMemoryCard: String,
  },
  embeddedOptions,
);

// 7.2. BATTERY AND CHARGE (PHONE / TABLET)

const BatteryAndChargeSchema = new MongooseSchema(
  {
    // COMMON
    batteryType: String,
    maxChargingPower: String,

    // PHONE
    batteryLife: String,
    batteryFeatures: stringArray(),

    // TABLET
    batteryCapacity: String,
    batteryTechnology: String,
    chargerIncluded: String,
  },
  embeddedOptions,
);

// 7.3. UTILITIES (PHONE / TABLET)

const UtilitiesSchema = new MongooseSchema(
  {
    // COMMON
    waterResistance: String,

    // PHONE: string[]
    // TABLET: string
    audioRecording: MongooseSchema.Types.Mixed,

    // PHONE
    advancedSecurity: String,
    supportedVideoFormats: stringArray(),
    supportedAudioFormats: stringArray(),

    // TABLET
    specialFeatures: stringArray(),
    radio: String,
  },
  embeddedOptions,
);

// 7.4. CONNECTIVITY (PHONE / TABLET)

const ConnectivitySchema = new MongooseSchema(
  {
    mobileNetwork: String,
    simType: String,
    voiceCallSupport: String,
    wifi: stringArray(),
    gps: stringArray(),
    bluetooth: String,
    connectorPort: String,
    headphoneJack: String,
    otherConnectivity: String,
  },
  embeddedOptions,
);

// 7.5. DESIGN AND MATERIALS (PHONE / TABLET)

const DesignAndMaterialsSchema = new MongooseSchema(
  {
    designType: String,
    materials: String,
    dimensions: String,
    weight: String,
    releaseDate: String,
  },
  embeddedOptions,
);

// ============================================================
// 8. MAIN PRODUCT SCHEMA
// ============================================================

@Schema({ collection: 'products' })
export class Product {
  // ==========================================================
  // 8.1. COMMON PRODUCT INFORMATION
  // ==========================================================

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  slug: string;

  @Prop({ required: true })
  image: string;

  @Prop({ required: true, type: String })
  brandId: string;

  @Prop({ required: true, type: String })
  categoryId: string;

  // ==========================================================
  // 8.2. SUMMARY SPECIFICATIONS
  // ==========================================================

  // PHONE / TABLET

  @Prop()
  screenTech?: string;

  @Prop()
  screenSize?: string;

  // LAPTOP

  @Prop()
  ram?: string;

  @Prop()
  ssd?: string;

  // ==========================================================
  // 8.3. PRODUCT VARIANTS
  // ==========================================================

  @Prop({
    type: [ProductVariantSchema],
    required: true,
    default: undefined,
  })
  variants: ProductVariant[];

  // ==========================================================
  // 8.4. PHONE SPECIFICATIONS
  // ==========================================================

  @Prop({ type: ProductSpecificationsSchema })
  specifications?: ProductSpecifications;

  @Prop({ type: PerformanceAndStorageSchema })
  performanceAndStorage?: InferSchemaType<
    typeof PerformanceAndStorageSchema
  >;

  @Prop({ type: CameraAndScreenSchema })
  cameraAndScreen?: InferSchemaType<
    typeof CameraAndScreenSchema
  >;

  // ==========================================================
  // 8.5. LAPTOP SPECIFICATIONS
  // ==========================================================

  @Prop({ type: ProcessorSchema })
  processor?: InferSchemaType<typeof ProcessorSchema>;

  @Prop({ type: GraphicsSchema })
  graphics?: InferSchemaType<typeof GraphicsSchema>;

  @Prop({ type: DisplaySchema })
  display?: InferSchemaType<typeof DisplaySchema>;

  @Prop({ type: ConnectivityAndExpansionSchema })
  connectivityAndExpansion?: InferSchemaType<
    typeof ConnectivityAndExpansionSchema
  >;

  @Prop({ type: DimensionsAndBatterySchema })
  dimensionsAndBattery?: InferSchemaType<
    typeof DimensionsAndBatterySchema
  >;

  // ==========================================================
  // 8.6. TABLET SPECIFICATIONS
  // ==========================================================

  @Prop({ type: ScreenSchema })
  screen?: InferSchemaType<typeof ScreenSchema>;

  @Prop({ type: OperatingSystemAndCpuSchema })
  operatingSystemAndCpu?: InferSchemaType<
    typeof OperatingSystemAndCpuSchema
  >;

  @Prop({ type: RearCameraSchema })
  rearCamera?: InferSchemaType<typeof RearCameraSchema>;

  @Prop({ type: FrontCameraSchema })
  frontCamera?: InferSchemaType<typeof FrontCameraSchema>;

  // ==========================================================
  // 8.7. SHARED SPECIFICATIONS
  // ==========================================================

  @Prop({ type: MemoryAndStorageSchema })
  memoryAndStorage?: InferSchemaType<
    typeof MemoryAndStorageSchema
  >;

  @Prop({ type: BatteryAndChargeSchema })
  batteryAndCharge?: InferSchemaType<
    typeof BatteryAndChargeSchema
  >;

  @Prop({ type: UtilitiesSchema })
  utilities?: InferSchemaType<typeof UtilitiesSchema>;

  @Prop({ type: ConnectivitySchema })
  connectivity?: InferSchemaType<typeof ConnectivitySchema>;

  @Prop({ type: DesignAndMaterialsSchema })
  designAndMaterials?: InferSchemaType<
    typeof DesignAndMaterialsSchema
  >;
}

export const ProductSchema = SchemaFactory.createForClass(Product);