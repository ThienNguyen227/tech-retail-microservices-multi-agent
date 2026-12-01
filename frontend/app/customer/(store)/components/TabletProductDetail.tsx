// 'use client';

// import { useEffect, useMemo, useState, type ReactNode } from 'react';
// import { useRouter } from 'next/navigation';
// import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';
// import { customerCartService } from '@/lib/axios/services/customer-services/cart_service';

// import {
//   BatteryCharging,
//   Camera,
//   Check,
//   ChevronDown,
//   Cpu,
//   Laptop,
//   MemoryStick,
//   Monitor,
//   ShieldCheck,
//   ShoppingCart,
//   Sparkles,
//   Truck,
//   RotateCcw,
//   Cable,
// } from 'lucide-react';

// type PromotionDiscount = {
//   promotionId: number;
//   promotionName: string;
//   sku: string;
//   discountType: string;
//   discountValue: string;
// };

// type TabletVariant = {
//   sku: string;
//   slug: string;
//   storage: string;
//   color: string;
//   colorSlug: string;
//   price: number;
//   images: string[];
// };

// type StringList = string[] | string | undefined;

// type Tablet = {
//   _id: string;
//   image: string;
//   name: string;
//   slug: string;
//   brandId: string;
//   categoryId: string;
//   screenTech?: string;
//   screenSize?: string;
//   variants: TabletVariant[];

//   screen?: {
//     screenTechnology?: string;
//     screenSize?: string;
//   };

//   operatingSystemAndCpu?: {
//     operatingSystem?: string;
//     cpu?: string;
//     cpuSpeed?: string;
//     gpu?: string;
//   };

//   memoryAndStorage?: {
//     randomAccessMemory?: string;
//     usableStorage?: string;
//     externalMemoryCard?: string;
//   };

//   rearCamera?: {
//     rearCameraResolution?: string;
//     rearVideoRecording?: StringList;
//     rearCameraFeatures?: StringList;
//     rearFlash?: string;
//   };

//   frontCamera?: {
//     frontCameraResolution?: string;
//     frontCameraFeatures?: StringList;
//   };

//   connectivity?: {
//     mobileNetwork?: string;
//     simType?: string;
//     voiceCallSupport?: string;
//     wifi?: StringList;
//     gps?: StringList;
//     bluetooth?: string;
//     connectorPort?: string;
//     headphoneJack?: string;
//     otherConnectivity?: string;
//   };

//   utilities?: {
//     specialFeatures?: StringList;
//     waterResistance?: string;
//     audioRecording?: string;
//     radio?: string;
//   };

//   batteryAndCharge?: {
//     batteryCapacity?: string;
//     batteryType?: string;
//     batteryTechnology?: string;
//     maxChargingPower?: string;
//     chargerIncluded?: string;
//   };

//   designAndMaterials?: {
//     materials?: string;
//     dimensions?: string;
//     weight?: string;
//     releaseDate?: string;
//   };
// };

// type TabletProductDetailProps = {
//   product: Tablet;
//   selectedSlug: string;
// };

// type DetailSectionProps = {
//   title: string;
//   subtitle: string;
//   icon: ReactNode;
//   children: ReactNode;
//   defaultOpen?: boolean;
// };

// type ColorOption = {
//   color: string;
//   colorSlug: string;
// };

// function normalizeList(value: StringList): string[] {
//   if (Array.isArray(value)) {
//     return value.filter(Boolean);
//   }

//   return value ? [value] : [];
// }

// function formatPrice(price: number): string {
//   return new Intl.NumberFormat('vi-VN', {
//     style: 'currency',
//     currency: 'VND',
//     maximumFractionDigits: 0,
//   }).format(price);
// }

// function DetailSection({
//   title,
//   subtitle,
//   icon,
//   children,
//   defaultOpen = false,
// }: DetailSectionProps) {
//   const [open, setOpen] = useState(defaultOpen);

//   return (
//     <section
//       className={`group overflow-hidden rounded-2xl border bg-white transition-all duration-300 ${
//         open
//           ? 'border-teal-200 shadow-md shadow-teal-900/5'
//           : 'border-slate-200 shadow-sm hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-lg'
//       }`}
//     >
//       <button
//         type="button"
//         onClick={() => setOpen((value) => !value)}
//         aria-expanded={open}
//         className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-teal-50/70 sm:px-5"
//       >
//         <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-800 transition-colors group-hover:bg-teal-200">
//           {icon}
//         </span>

//         <span className="min-w-0 flex-1">
//           <span className="block text-sm font-semibold text-slate-800">
//             {title}
//           </span>
//           <span className="mt-0.5 block text-xs text-slate-500">
//             {subtitle}
//           </span>
//         </span>

//         <ChevronDown
//           size={18}
//           className={`shrink-0 text-slate-400 transition-transform duration-300 ${
//             open ? 'rotate-180 text-teal-700' : ''
//           }`}
//         />
//       </button>

//       <div
//         className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
//           open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
//         }`}
//       >
//         <div className="overflow-hidden">
//           <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2 sm:px-5">
//             {children}
//           </div>
//         </div>
//       </div>
//     </section>
//   );
// }

// function InfoRow({
//   label,
//   value,
// }: {
//   label: string;
//   value?: string | number | boolean | null;
// }) {
//   if (value === undefined || value === null || value === '') {
//     return null;
//   }

//   const displayValue =
//     typeof value === 'boolean' ? (value ? 'Có' : 'Không') : value;

//   return (
//     <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-4 border-b border-slate-100 py-3 last:border-0">
//       <span className="text-sm leading-6 text-slate-500">{label}</span>
//       <span className="break-words text-right text-sm font-medium leading-6 text-slate-800">
//         {displayValue}
//       </span>
//     </div>
//   );
// }

// function InfoList({
//   label,
//   value,
// }: {
//   label: string;
//   value?: StringList;
// }) {
//   const items = normalizeList(value);

//   if (!items.length) {
//     return null;
//   }

//   return (
//     <div className="border-b border-slate-100 py-3 last:border-0">
//       <p className="mb-2 text-sm text-slate-500">{label}</p>

//       <div className="flex flex-wrap gap-2">
//         {items.map((item, index) => (
//           <span
//             key={`${item}-${index}`}
//             className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs leading-5 text-teal-800 transition-colors hover:border-teal-200 hover:bg-teal-100"
//           >
//             {item}
//           </span>
//         ))}
//       </div>
//     </div>
//   );
// }

// export default function TabletProductDetail({
//   product,
//   selectedSlug,
// }: TabletProductDetailProps) {
//   const router = useRouter();

//   const initialVariant =
//     product.variants.find((variant) => variant.slug === selectedSlug) ??
//     product.variants[0];

//   const [selectedStorage, setSelectedStorage] = useState(
//     initialVariant?.storage ?? '',
//   );
//   const [selectedColorSlug, setSelectedColorSlug] = useState(
//     initialVariant?.colorSlug ?? '',
//   );
//   const [selectedImageIndex, setSelectedImageIndex] = useState(0);
//   const [isAddingToCart, setIsAddingToCart] = useState(false);
//   const [promotion, setPromotion] = useState<PromotionDiscount | null>(null);

//   useEffect(() => {
//     setSelectedStorage(initialVariant?.storage ?? '');
//     setSelectedColorSlug(initialVariant?.colorSlug ?? '');
//     setSelectedImageIndex(0);
//   }, [initialVariant]);

//   const storageOptions = useMemo(
//     () => [...new Set(product.variants.map((variant) => variant.storage))],
//     [product.variants],
//   );

//   const colorOptions = useMemo<ColorOption[]>(() => {
//     const colors = new Map<string, ColorOption>();

//     product.variants.forEach((variant) => {
//       if (!colors.has(variant.colorSlug)) {
//         colors.set(variant.colorSlug, {
//           color: variant.color,
//           colorSlug: variant.colorSlug,
//         });
//       }
//     });

//     return [...colors.values()];
//   }, [product.variants]);

//   const selectedVariant =
//     product.variants.find(
//       (variant) =>
//         variant.storage === selectedStorage &&
//         variant.colorSlug === selectedColorSlug,
//     ) ?? initialVariant;

//   useEffect(() => {
//     if (!selectedVariant?.sku) {
//       setPromotion(null);
//       return;
//     }

//     let cancelled = false;

//     async function fetchPromotion() {
//       setPromotion(null);

//       try {
//         const result =
//           await customerPromotionService.getDirectDiscount(
//             selectedVariant.sku,
//           );

//         if (!cancelled) {
//           setPromotion(result ?? null);
//         }
//       } catch (error) {
//         console.error('Không thể lấy khuyến mãi:', error);

//         if (!cancelled) {
//           setPromotion(null);
//         }
//       }
//     }

//     fetchPromotion();

//     return () => {
//       cancelled = true;
//     };
//   }, [selectedVariant?.sku]);

//   const originalPrice = selectedVariant?.price ?? 0;
//   const discountValue = Number(promotion?.discountValue ?? 0);

//   const discountAmount =
//     promotion?.discountType === 'PERCENTAGE'
//       ? Math.round((originalPrice * discountValue) / 100)
//       : promotion?.discountType === 'FIXED_AMOUNT'
//         ? discountValue
//         : 0;

//   const savedAmount = Math.min(
//     Math.max(discountAmount, 0),
//     originalPrice,
//   );

//   const finalPrice = Math.max(originalPrice - savedAmount, 0);
//   const hasPromotion = Boolean(promotion && savedAmount > 0);

//   const discountLabel =
//     promotion?.discountType === 'PERCENTAGE'
//       ? `-${discountValue}%`
//       : `-${formatPrice(savedAmount)}`;

//   const currentImages = selectedVariant?.images?.length
//     ? selectedVariant.images
//     : [product.image];

//   const currentImage =
//     currentImages[selectedImageIndex] ?? currentImages[0] ?? product.image;

//   const screenTechnology =
//     product.screen?.screenTechnology ?? product.screenTech;

//   const screenSize = product.screen?.screenSize ?? product.screenSize;

//   function changeVariant(variant: TabletVariant) {
//     setSelectedStorage(variant.storage);
//     setSelectedColorSlug(variant.colorSlug);
//     setSelectedImageIndex(0);

//     if (variant.slug !== selectedSlug) {
//       router.push(`/customer/product-detail/${variant.slug}`);
//     }
//   }

//   function handleStorageChange(storage: string) {
//     const variant = product.variants.find(
//       (item) =>
//         item.storage === storage && item.colorSlug === selectedColorSlug,
//     );

//     if (variant) {
//       changeVariant(variant);
//     }
//   }

//   function handleColorChange(colorSlug: string) {
//     const variant = product.variants.find(
//       (item) =>
//         item.storage === selectedStorage && item.colorSlug === colorSlug,
//     );

//     if (variant) {
//       changeVariant(variant);
//     }
//   }

//   async function handleAddToCart() {
//     if (!selectedVariant) {
//       alert('Vui lòng chọn phiên bản sản phẩm!');
//       return;
//     }

//     const userId = sessionStorage.getItem('userId');

//     if (!userId) {
//       alert('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng!');
//       router.push('/customer/login');
//       return;
//     }

//     setIsAddingToCart(true);

//     try {
//       const imageUrl = selectedVariant.images?.[0] || product.image;

//       await customerCartService.addItem({
//         userId,
//         item: {
//           productId: product._id,
//           sku: selectedVariant.sku,
//           variantSlug: selectedVariant.slug,
//           productName: `${product.name} ${selectedVariant.storage} ${selectedVariant.color}`,
//           imageUrl,
//           quantity: 1,
//           price: selectedVariant.price,
//         },
//       });

//       alert('Thêm vào giỏ hàng thành công!');
//       window.dispatchEvent(new Event('cart-updated'));
//     } catch (error: unknown) {
//       console.error('Lỗi khi thêm sản phẩm vào giỏ hàng:', error);

//       const message =
//         error instanceof Error
//           ? error.message
//           : 'Có lỗi xảy ra khi thêm vào giỏ hàng!';

//       alert(message);
//     } finally {
//       setIsAddingToCart(false);
//     }
//   }

//   if (!product.variants?.length || !selectedVariant) {
//     return (
//       <div className="mx-auto max-w-7xl px-4 py-12">
//         <p className="text-center text-slate-500">
//           Sản phẩm hiện chưa có phiên bản để hiển thị.
//         </p>
//       </div>
//     );
//   }

//   return (
//     <main className="min-h-screen bg-slate-50">
//       <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
//         <nav className="mb-6 flex flex-wrap items-center gap-2 text-sm text-slate-500">
//           <button
//             type="button"
//             onClick={() => router.push('/')}
//             className="transition-colors hover:text-teal-700"
//           >
//             Trang chủ
//           </button>
//           <span className="text-slate-300">/</span>
//           <button
//             type="button"
//             onClick={() => router.push('/customer/products?category=tablet')}
//             className="transition-colors hover:text-teal-700"
//           >
//             Máy tính bảng
//           </button>
//           <span className="text-slate-300">/</span>
//           <span className="font-medium text-slate-800">{product.name}</span>
//         </nav>

//         <h1 className="mb-6 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
//           {product.name}
//         </h1>

//         <div className="mb-12 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
//           <div className="lg:col-span-5">
//             <div className="group h-full rounded-3xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-teal-200 hover:shadow-xl sm:p-5">
//               <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-teal-50 via-white to-cyan-50">
//                 {hasPromotion && (
//                   <span className="absolute left-3 top-3 z-10 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-md">
//                     {discountLabel}
//                   </span>
//                 )}

//                 <img
//                   src={`/product/tablet/${currentImage}`}
//                   alt={`${product.name} ${selectedVariant.color}`}
//                   onError={(event) => {
//                     const image = event.currentTarget;

//                     if (image.dataset.fallbackApplied === 'true') return;

//                     image.dataset.fallbackApplied = 'true';
//                     image.src = `/product/tablet/${product.image}`;
//                   }}
//                   className="h-full w-full object-contain p-6 transition-transform duration-500 ease-out group-hover:scale-105 sm:p-8"
//                 />
//               </div>

//               {currentImages.length > 1 && (
//                 <div className="mt-4 grid grid-cols-4 gap-3">
//                   {currentImages.map((image, index) => {
//                     const isSelected = index === selectedImageIndex;

//                     return (
//                       <button
//                         key={`${image}-${index}`}
//                         type="button"
//                         onClick={() => setSelectedImageIndex(index)}
//                         aria-label={`Xem ảnh ${index + 1}`}
//                         aria-pressed={isSelected}
//                         className={`aspect-square overflow-hidden rounded-xl border-2 bg-slate-50 transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${
//                           isSelected
//                             ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-600/15'
//                             : 'border-slate-200 hover:border-teal-300'
//                         }`}
//                       >
//                         <img
//                           src={`/product/tablet/${image}`}
//                           alt={`${product.name} ${index + 1}`}
//                           className="h-full w-full object-contain p-2"
//                         />
//                       </button>
//                     );
//                   })}
//                 </div>
//               )}
//             </div>
//           </div>

//           <div className="lg:col-span-7">
//             <div className="h-full rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 hover:border-teal-200 hover:shadow-xl sm:p-7">
//               <div className="border-b border-slate-100 pb-5">
//                 <div className="mb-2 flex flex-wrap items-center gap-2">
//                   <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
//                     Máy tính bảng
//                   </span>
//                   <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
//                     <Sparkles size={13} />
//                     Sản phẩm nổi bật
//                   </span>
//                 </div>

//                 <h2 className="text-2xl font-bold tracking-tight text-slate-900">
//                   {product.name}
//                 </h2>

//                 <p className="mt-2 text-sm text-slate-500">
//                   {selectedVariant.storage} · {selectedVariant.color}
//                 </p>

//                 <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
//                   <span>Màn hình: {screenSize ?? 'Đang cập nhật'}</span>
//                   <span>
//                     Công nghệ: {screenTechnology ?? 'Đang cập nhật'}
//                   </span>
//                 </div>
//               </div>

//               <div className="my-5 rounded-2xl bg-gradient-to-r from-teal-50 to-cyan-50 p-4 sm:p-5">
//                 <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
//                   Giá bán
//                 </p>

//                 {hasPromotion ? (
//                   <>
//                     <div className="mt-2 flex flex-wrap items-center gap-2">
//                       <p className="text-3xl font-bold tracking-tight text-teal-800">
//                         {formatPrice(finalPrice)}
//                       </p>
//                       <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
//                         {discountLabel}
//                       </span>
//                     </div>

//                     <p className="mt-1 text-sm text-slate-500 line-through">
//                       {formatPrice(originalPrice)}
//                     </p>

//                     <p className="mt-2 text-sm font-medium text-rose-700">
//                       Tiết kiệm {formatPrice(savedAmount)}
//                     </p>

//                     {promotion?.promotionName && (
//                       <p className="mt-2 text-xs text-slate-600">
//                         Khuyến mãi: {promotion.promotionName}
//                       </p>
//                     )}
//                   </>
//                 ) : (
//                   <p className="mt-2 text-3xl font-bold tracking-tight text-teal-800">
//                     {formatPrice(originalPrice)}
//                   </p>
//                 )}
//               </div>

//               <div className="border-b border-slate-100 py-5">
//                 <h3 className="text-sm font-semibold text-slate-800">
//                   Bộ nhớ
//                 </h3>
//                 <p className="mt-1 text-xs text-slate-500">
//                   Đang chọn: {selectedStorage}
//                 </p>

//                 <div className="mt-3 flex flex-wrap gap-2">
//                   {storageOptions.map((storage) => {
//                     const isSelected = storage === selectedStorage;
//                     const available = product.variants.some(
//                       (variant) =>
//                         variant.storage === storage &&
//                         variant.colorSlug === selectedColorSlug,
//                     );

//                     return (
//                       <button
//                         key={storage}
//                         type="button"
//                         disabled={!available}
//                         onClick={() => handleStorageChange(storage)}
//                         aria-pressed={isSelected}
//                         className={`relative rounded-xl border px-3 py-2 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
//                           isSelected
//                             ? 'border-teal-600 bg-teal-50 text-teal-800 shadow-sm'
//                             : available
//                               ? 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50'
//                               : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
//                         }`}
//                       >
//                         {storage}
//                         {isSelected && (
//                           <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-teal-600 text-white shadow-sm">
//                             <Check size={12} />
//                           </span>
//                         )}
//                       </button>
//                     );
//                   })}
//                 </div>
//               </div>

//               <div className="border-b border-slate-100 py-5">
//                 <h3 className="text-sm font-semibold text-slate-800">
//                   Màu sắc
//                 </h3>
//                 <p className="mt-1 text-xs text-slate-500">
//                   Đang chọn: {selectedVariant.color}
//                 </p>

//                 <div className="mt-3 flex flex-wrap gap-2">
//                   {colorOptions.map(({ colorSlug, color }) => {
//                     const isSelected = colorSlug === selectedColorSlug;
//                     const available = product.variants.some(
//                       (variant) =>
//                         variant.storage === selectedStorage &&
//                         variant.colorSlug === colorSlug,
//                     );

//                     return (
//                       <button
//                         key={colorSlug}
//                         type="button"
//                         disabled={!available}
//                         onClick={() => handleColorChange(colorSlug)}
//                         aria-pressed={isSelected}
//                         className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 transition-all duration-200 hover:-translate-y-0.5 ${
//                           isSelected
//                             ? 'border-teal-600 bg-teal-50 text-teal-800 shadow-sm'
//                             : available
//                               ? 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50'
//                               : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
//                         }`}
//                       >
//                         <span className="text-sm font-medium">{color}</span>
//                         {isSelected && (
//                           <Check size={15} className="text-teal-700" />
//                         )}
//                       </button>
//                     );
//                   })}
//                 </div>
//               </div>

//               <div className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3">
//                 <span className="text-xs text-slate-400">Mã sản phẩm</span>
//                 <span className="text-xs font-semibold text-slate-700">
//                   {selectedVariant.sku}
//                 </span>
//               </div>

//               <div className="mt-5">
//                 <button
//                   type="button"
//                   onClick={handleAddToCart}
//                   disabled={isAddingToCart}
//                   className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-teal-700 text-sm font-semibold text-teal-800 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
//                 >
//                   <ShoppingCart size={19} />
//                   {isAddingToCart ? 'Đang thêm...' : 'Thêm vào giỏ'}
//                 </button>
//               </div>

//               <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
//                 <div className="flex items-center gap-2 text-xs text-slate-500">
//                   <ShieldCheck size={17} className="shrink-0 text-teal-700" />
//                   Bảo hành chính hãng
//                 </div>
//                 <div className="flex items-center gap-2 text-xs text-slate-500">
//                   <Truck size={17} className="shrink-0 text-teal-700" />
//                   Giao hàng toàn quốc
//                 </div>
//                 <div className="flex items-center gap-2 text-xs text-slate-500">
//                   <RotateCcw size={17} className="shrink-0 text-teal-700" />
//                   Hỗ trợ đổi trả
//                 </div>
//               </div>
//             </div>
//           </div>
//         </div>

//         <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
//           <div className="mb-6">
//             <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
//               Thông số kỹ thuật
//             </h2>
//             <p className="mt-2 text-sm text-slate-500">
//               Thông tin cấu hình và tính năng chi tiết của máy tính bảng
//             </p>
//           </div>

//           <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
//             <DetailSection
//               title="Màn hình"
//               subtitle="Kích thước và công nghệ hiển thị"
//               defaultOpen
//               icon={<Monitor size={18} />}
//             >
//               <InfoRow label="Công nghệ màn hình" value={screenTechnology} />
//               <InfoRow label="Kích thước màn hình" value={screenSize} />
//             </DetailSection>

//             <DetailSection
//               title="Hệ điều hành và CPU"
//               subtitle="Nền tảng xử lý và đồ họa"
//               icon={<Cpu size={18} />}
//             >
//               <InfoRow
//                 label="Hệ điều hành"
//                 value={product.operatingSystemAndCpu?.operatingSystem}
//               />
//               <InfoRow label="CPU" value={product.operatingSystemAndCpu?.cpu} />
//               <InfoRow
//                 label="Tốc độ CPU"
//                 value={product.operatingSystemAndCpu?.cpuSpeed}
//               />
//               <InfoRow label="GPU" value={product.operatingSystemAndCpu?.gpu} />
//             </DetailSection>

//             <DetailSection
//               title="Bộ nhớ và lưu trữ"
//               subtitle="Dung lượng và khả năng mở rộng"
//               icon={<MemoryStick size={18} />}
//             >
//               <InfoRow
//                 label="RAM"
//                 value={product.memoryAndStorage?.randomAccessMemory}
//               />
//               <InfoRow label="Bộ nhớ trong" value={selectedVariant.storage} />
//               <InfoRow
//                 label="Dung lượng khả dụng"
//                 value={product.memoryAndStorage?.usableStorage}
//               />
//               <InfoRow
//                 label="Thẻ nhớ ngoài"
//                 value={product.memoryAndStorage?.externalMemoryCard}
//               />
//             </DetailSection>

//             <DetailSection
//               title="Camera sau"
//               subtitle="Chụp ảnh và quay video"
//               icon={<Camera size={18} />}
//             >
//               <InfoRow
//                 label="Độ phân giải"
//                 value={product.rearCamera?.rearCameraResolution}
//               />
//               <InfoList
//                 label="Quay video"
//                 value={product.rearCamera?.rearVideoRecording}
//               />
//               <InfoList
//                 label="Tính năng camera"
//                 value={product.rearCamera?.rearCameraFeatures}
//               />
//               <InfoRow label="Đèn flash" value={product.rearCamera?.rearFlash} />
//             </DetailSection>

//             <DetailSection
//               title="Camera trước"
//               subtitle="Camera selfie và gọi video"
//               icon={<Camera size={18} />}
//             >
//               <InfoRow
//                 label="Độ phân giải"
//                 value={product.frontCamera?.frontCameraResolution}
//               />
//               <InfoList
//                 label="Tính năng camera"
//                 value={product.frontCamera?.frontCameraFeatures}
//               />
//             </DetailSection>

//             <DetailSection
//               title="Pin và sạc"
//               subtitle="Dung lượng pin và công nghệ sạc"
//               icon={<BatteryCharging size={18} />}
//             >
//               <InfoRow
//                 label="Dung lượng pin"
//                 value={product.batteryAndCharge?.batteryCapacity}
//               />
//               <InfoRow
//                 label="Loại pin"
//                 value={product.batteryAndCharge?.batteryType}
//               />
//               <InfoRow
//                 label="Công nghệ pin"
//                 value={product.batteryAndCharge?.batteryTechnology}
//               />
//               <InfoRow
//                 label="Công suất sạc tối đa"
//                 value={product.batteryAndCharge?.maxChargingPower}
//               />
//               <InfoRow
//                 label="Củ sạc đi kèm"
//                 value={product.batteryAndCharge?.chargerIncluded}
//               />
//             </DetailSection>

//             <DetailSection
//               title="Kết nối"
//               subtitle="Mạng di động và cổng giao tiếp"
//               icon={<Cable size={18} />}
//             >
//               <InfoRow
//                 label="Mạng di động"
//                 value={product.connectivity?.mobileNetwork}
//               />
//               <InfoRow label="Loại SIM" value={product.connectivity?.simType} />
//               <InfoRow
//                 label="Hỗ trợ nghe gọi"
//                 value={product.connectivity?.voiceCallSupport}
//               />
//               <InfoList label="Wi-Fi" value={product.connectivity?.wifi} />
//               <InfoList label="Định vị GPS" value={product.connectivity?.gps} />
//               <InfoRow
//                 label="Bluetooth"
//                 value={product.connectivity?.bluetooth}
//               />
//               <InfoRow
//                 label="Cổng kết nối"
//                 value={product.connectivity?.connectorPort}
//               />
//               <InfoRow
//                 label="Jack tai nghe"
//                 value={product.connectivity?.headphoneJack}
//               />
//               <InfoRow
//                 label="Kết nối khác"
//                 value={product.connectivity?.otherConnectivity}
//               />
//             </DetailSection>

//             <DetailSection
//               title="Tiện ích"
//               subtitle="Tính năng bổ sung"
//               icon={<Laptop size={18} />}
//             >
//               <InfoList
//                 label="Tính năng đặc biệt"
//                 value={product.utilities?.specialFeatures}
//               />
//               <InfoRow
//                 label="Kháng nước, bụi"
//                 value={product.utilities?.waterResistance}
//               />
//               <InfoRow
//                 label="Ghi âm"
//                 value={product.utilities?.audioRecording}
//               />
//               <InfoRow label="Radio" value={product.utilities?.radio} />
//             </DetailSection>

//             <DetailSection
//               title="Thiết kế và chất liệu"
//               subtitle="Kích thước, khối lượng và thời điểm ra mắt"
//               icon={<Laptop size={18} />}
//             >
//               <InfoRow
//                 label="Chất liệu"
//                 value={product.designAndMaterials?.materials}
//               />
//               <InfoRow
//                 label="Kích thước"
//                 value={product.designAndMaterials?.dimensions}
//               />
//               <InfoRow
//                 label="Khối lượng"
//                 value={product.designAndMaterials?.weight}
//               />
//               <InfoRow
//                 label="Thời điểm ra mắt"
//                 value={product.designAndMaterials?.releaseDate}
//               />
//             </DetailSection>
//           </div>
//         </section>
//       </div>
//     </main>
//   );
// }

'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';
import { customerCartService } from '@/lib/axios/services/customer-services/cart_service';

import {
  BatteryCharging,
  Camera,
  Check,
  ChevronDown,
  Cpu,
  Laptop,
  MemoryStick,
  Monitor,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Truck,
  RotateCcw,
  Cable,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  RefreshCw,
  X,
  House,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';

type PromotionDiscount = {
  promotionId: number;
  promotionName: string;
  sku: string;
  discountType: string;
  discountValue: string;
};

type TabletVariant = {
  sku: string;
  slug: string;
  storage: string;
  color: string;
  colorSlug: string;
  price: number;
  images: string[];
};

type StringList = string[] | string | undefined;

type Tablet = {
  _id: string;
  image: string;
  name: string;
  slug: string;
  brandId: string;
  categoryId: string;
  screenTech?: string;
  screenSize?: string;
  variants: TabletVariant[];

  screen?: {
    screenTechnology?: string;
    screenSize?: string;
  };

  operatingSystemAndCpu?: {
    operatingSystem?: string;
    cpu?: string;
    cpuSpeed?: string;
    gpu?: string;
  };

  memoryAndStorage?: {
    randomAccessMemory?: string;
    usableStorage?: string;
    externalMemoryCard?: string;
  };

  rearCamera?: {
    rearCameraResolution?: string;
    rearVideoRecording?: StringList;
    rearCameraFeatures?: StringList;
    rearFlash?: string;
  };

  frontCamera?: {
    frontCameraResolution?: string;
    frontCameraFeatures?: StringList;
  };

  connectivity?: {
    mobileNetwork?: string;
    simType?: string;
    voiceCallSupport?: string;
    wifi?: StringList;
    gps?: StringList;
    bluetooth?: string;
    connectorPort?: string;
    headphoneJack?: string;
    otherConnectivity?: string;
  };

  utilities?: {
    specialFeatures?: StringList;
    waterResistance?: string;
    audioRecording?: string;
    radio?: string;
  };

  batteryAndCharge?: {
    batteryCapacity?: string;
    batteryType?: string;
    batteryTechnology?: string;
    maxChargingPower?: string;
    chargerIncluded?: string;
  };

  designAndMaterials?: {
    materials?: string;
    dimensions?: string;
    weight?: string;
    releaseDate?: string;
  };
};

type TabletProductDetailProps = {
  product: Tablet;
  selectedSlug: string;
};

type DetailSectionProps = {
  title: string;
  subtitle: string;
  icon: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
};

type ColorOption = {
  color: string;
  colorSlug: string;
};

function normalizeList(value: StringList): string[] {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }

  return value ? [value] : [];
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(price);
}

function DetailSection({
  title,
  subtitle,
  icon,
  children,
  defaultOpen = false,
}: DetailSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      className={`group overflow-hidden rounded-2xl border bg-white transition-all duration-300 ${
        open
          ? 'border-teal-200 shadow-md shadow-teal-900/5'
          : 'border-slate-200 shadow-sm hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-lg'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-teal-50/70 sm:px-5"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-800 transition-colors group-hover:bg-teal-200">
          {icon}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-800">
            {title}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {subtitle}
          </span>
        </span>

        <ChevronDown
          size={18}
          className={`shrink-0 text-slate-400 transition-transform duration-300 ${
            open ? 'rotate-180 text-teal-700' : ''
          }`}
        />
      </button>

      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2 sm:px-5">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value?: string | number | boolean | null;
}) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const displayValue =
    typeof value === 'boolean' ? (value ? 'Có' : 'Không') : value;

  return (
    <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-4 border-b border-slate-100 py-3 last:border-0">
      <span className="text-sm leading-6 text-slate-500">{label}</span>
      <span className="break-words text-right text-sm font-medium leading-6 text-slate-800">
        {displayValue}
      </span>
    </div>
  );
}

function InfoList({
  label,
  value,
}: {
  label: string;
  value?: StringList;
}) {
  const items = normalizeList(value);

  if (!items.length) {
    return null;
  }

  return (
    <div className="border-b border-slate-100 py-3 last:border-0">
      <p className="mb-2 text-sm text-slate-500">{label}</p>

      <div className="flex flex-wrap gap-2">
        {items.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs leading-5 text-teal-800 transition-colors hover:border-teal-200 hover:bg-teal-100"
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

type TabletToastData = {
  kind: "success" | "error";
  title: string;
  message: string;
  action?: { label: string; href: string };
};

const TABLET_TOAST_DURATION = { success: 5000, error: 8000 } as const;

function TabletToast({ toast, onClose }: {
  toast: TabletToastData;
  onClose: () => void;
}) {
  const success = toast.kind === "success";
  const Icon = success ? CheckCircle2 : AlertCircle;
  const accent = success ? "bg-emerald-500" : "bg-rose-500";
  const duration = TABLET_TOAST_DURATION[toast.kind];

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-3 top-4 z-[120] sm:left-auto sm:right-6 sm:top-6 sm:w-[390px] [color-scheme:light]">
      <style>{`
        @keyframes tabletToastEnter {
          from { opacity: 0; transform: translateX(14px) translateY(-6px); }
          to { opacity: 1; transform: translateX(0) translateY(0); }
        }
        @keyframes tabletToastProgress {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: 100; }
        }
        @media (prefers-reduced-motion: no-preference) {
          .tablet-toast-enter { animation: tabletToastEnter 240ms ease-out both; }
          .tablet-toast-progress { animation-name: tabletToastProgress; animation-timing-function: linear; animation-fill-mode: forwards; }
        }
      `}</style>
      <div className={`tablet-toast-enter pointer-events-auto relative overflow-hidden rounded-2xl border bg-white text-slate-800 shadow-[0_12px_36px_rgba(15,23,42,0.13)] ${success ? "border-emerald-100" : "border-rose-100"}`}>
        <div className={`absolute inset-y-0 left-0 w-1 ${accent}`} aria-hidden="true" />
        <div className="flex items-start gap-3 p-4 pl-5">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${success ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
            <Icon size={23} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1" role={success ? "status" : "alert"}>
            <p className="text-sm font-semibold leading-5 text-slate-800">{toast.title}</p>
            <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{toast.message}</p>
            {toast.action && (
              <Link href={toast.action.href} onClick={onClose} className="mt-2 inline-flex text-sm font-semibold text-teal-700 underline-offset-4 hover:underline">
                {toast.action.label} <ChevronRight size={16} />
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="relative -mr-1 -mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            {/* Vòng tròn đếm ngược bao quanh nút đóng. */}
            <svg
              viewBox="0 0 36 36"
              className="pointer-events-none absolute inset-0 h-full w-full"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="18"
                cy="18"
                r="15"
                strokeWidth="2.5"
                stroke="currentColor"
                className={success ? "text-emerald-100" : "text-rose-100"}
              />
              <circle
                cx="18"
                cy="18"
                r="15"
                pathLength={100}
                strokeDasharray="100 100"
                strokeDashoffset={0}
                strokeWidth="2.5"
                strokeLinecap="round"
                stroke="currentColor"
                transform="rotate(-90 18 18)"
                className={`tablet-toast-progress ${success ? "text-emerald-500" : "text-rose-500"}`}
                style={{ animationDuration: `${duration}ms` }}
              />
            </svg>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function getErrorMessage(error: unknown, service: "Cart Service" | "Promotion Service", fallback: string): string {
  const err = error as {
    code?: string;
    message?: string;
    response?: { status?: number; data?: { message?: unknown } | string };
  } | null;
  const status = err?.response?.status;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.";
  }
  if (err?.code === "ECONNABORTED" || err?.code === "ETIMEDOUT" || status === 408 || status === 504) {
    return `${service}: Phản hồi quá thời gian. Vui lòng kiểm tra lại dữ liệu trước khi thử lại.`;
  }
  if (err?.code === "ERR_NETWORK" || err?.message === "Network Error" || status === 502 || status === 503) {
    return `${service}: Không thể kết nối. Dịch vụ hoặc API Gateway có thể đang gián đoạn.`;
  }
  if (status === 401) return `${service}: Phiên đăng nhập không hợp lệ hoặc đã hết hạn.`;
  if (status === 403) return `${service}: Bạn không có quyền thực hiện thao tác này.`;
  if (status === 429) return `${service}: Quá nhiều yêu cầu. Vui lòng thử lại sau.`;
  if (status && status >= 500) return `${service}: Dịch vụ đang gặp sự cố (HTTP ${status}).`;
  const data = err?.response?.data;
  const message = typeof data === "string" ? data : data?.message;
  if (Array.isArray(message)) {
    const details = message.filter((item): item is string => typeof item === "string" && Boolean(item.trim()));
    if (details.length) return details.join("\n");
  }
  if (typeof message === "string" && message.trim() && !/^\s*</.test(message)) return message;
  return fallback;
}

function getHttpStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}

type PromotionResult = {
  sku: string;
  attempt: number;
  data: PromotionDiscount | null;
  error: string;
};

export default function TabletProductDetail({
  product,
  selectedSlug,
}: TabletProductDetailProps) {
  const router = useRouter();

  const variants = useMemo(() => product.variants ?? [], [product.variants]);

  const initialVariant =
    variants.find((variant) => variant.slug === selectedSlug) ??
    variants[0];

  const [selectedStorage, setSelectedStorage] = useState(
    initialVariant?.storage ?? '',
  );
  const [selectedColorSlug, setSelectedColorSlug] = useState(
    initialVariant?.colorSlug ?? '',
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const cartRequestPending = useRef(false);
  const [toast, setToast] = useState<TabletToastData | null>(null);
  const [toastVersion, setToastVersion] = useState(0);
  const [promotionResult, setPromotionResult] = useState<PromotionResult | null>(null);
  const [promotionAttempt, setPromotionAttempt] = useState(0);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TABLET_TOAST_DURATION[toast.kind]);
    return () => window.clearTimeout(timer);
  }, [toast, toastVersion]);

  function showToast(nextToast: TabletToastData) {
    setToastVersion((version) => version + 1);
    setToast(nextToast);
  }

  useEffect(() => {
    setSelectedStorage(initialVariant?.storage ?? '');
    setSelectedColorSlug(initialVariant?.colorSlug ?? '');
    setSelectedImageIndex(0);
  }, [initialVariant?.storage, initialVariant?.colorSlug, selectedSlug, product._id]);

  const storageOptions = useMemo(
    () => [...new Set(variants.map((variant) => variant.storage))],
    [variants],
  );

  const colorOptions = useMemo<ColorOption[]>(() => {
    const colors = new Map<string, ColorOption>();

    variants.forEach((variant) => {
      if (!colors.has(variant.colorSlug)) {
        colors.set(variant.colorSlug, {
          color: variant.color,
          colorSlug: variant.colorSlug,
        });
      }
    });

    return [...colors.values()];
  }, [variants]);

  const selectedVariant =
    variants.find(
      (variant) =>
        variant.storage === selectedStorage &&
        variant.colorSlug === selectedColorSlug,
    ) ?? initialVariant;

  const selectedSku = selectedVariant?.sku;
  const resolvedPromotion = promotionResult?.sku === selectedSku && promotionResult?.attempt === promotionAttempt
    ? promotionResult : null;
  const promotion = resolvedPromotion?.data ?? null;
  const promotionLoading = Boolean(selectedSku && !resolvedPromotion);
  const promotionError = resolvedPromotion?.error ?? '';

  useEffect(() => {
    if (!selectedSku) return;
    const sku = selectedSku;
    let cancelled = false;

    async function loadPromotion() {
      try {
        const result = await customerPromotionService.getDirectDiscount(sku);
        if (!cancelled) {
          setPromotionResult({
            sku,
            attempt: promotionAttempt,
            data: result ?? null,
            error: '',
          });
        }
      } catch (error) {
        if (!cancelled) {
          setPromotionResult({
            sku,
            attempt: promotionAttempt,
            data: null,
            error: getHttpStatus(error) === 404 ? '' : getErrorMessage(error, 'Promotion Service', 'Chưa tải được thông tin khuyến mãi.'),
          });
        }
      }
    }

    void loadPromotion();
    return () => { cancelled = true; };
  }, [selectedSku, promotionAttempt]);

  const originalPrice = selectedVariant?.price ?? 0;
  const discountValue = Number(promotion?.discountValue ?? 0);

  const discountAmount =
    promotion?.discountType === 'PERCENTAGE'
      ? Math.round((originalPrice * discountValue) / 100)
      : promotion?.discountType === 'FIXED_AMOUNT'
        ? discountValue
        : 0;

  const savedAmount = Math.min(
    Math.max(discountAmount, 0),
    originalPrice,
  );

  const finalPrice = Math.max(originalPrice - savedAmount, 0);
  const hasPromotion = Boolean(promotion && savedAmount > 0);

  const discountLabel =
    promotion?.discountType === 'PERCENTAGE'
      ? `-${discountValue}%`
      : `-${formatPrice(savedAmount)}`;

  const images = selectedVariant?.images?.length ? selectedVariant.images : [product.image];
  const imageIndex = Math.min(selectedImageIndex, Math.max(0, images.length - 1));
  const currentImage = images[imageIndex] ?? images[0] ?? product.image;

  const screenTechnology =
    product.screen?.screenTechnology ?? product.screenTech;

  const screenSize = product.screen?.screenSize ?? product.screenSize;

  function changeVariant(variant: TabletVariant) {
    if (cartRequestPending.current) return;
    setSelectedStorage(variant.storage);
    setSelectedColorSlug(variant.colorSlug);
    setSelectedImageIndex(0);

    if (variant.slug !== selectedSlug) {
      router.push(`/customer/product-detail/${variant.slug}`);
    }
  }

  function handleStorageChange(storage: string) {
    const variant = variants.find(
      (item) =>
        item.storage === storage && item.colorSlug === selectedColorSlug,
    );

    if (variant) {
      changeVariant(variant);
    }
  }

  function handleColorChange(colorSlug: string) {
    const variant = variants.find(
      (item) =>
        item.storage === selectedStorage && item.colorSlug === colorSlug,
    );

    if (variant) {
      changeVariant(variant);
    }
  }

  async function handleAddToCart() {
    if (cartRequestPending.current) return;
    if (!selectedVariant) {
      showToast({ kind: 'error', title: 'Chưa chọn phiên bản', message: 'Vui lòng chọn phiên bản sản phẩm!' });
      return;
    }

    const userId = sessionStorage.getItem('userId');

    if (!userId) {
      showToast({
        kind: 'error',
        title: 'Bạn chưa đăng nhập',
        message: 'Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.',
        action: { label: 'Đăng nhập ngay', href: '/customer/login' },
      });
      return;
    }

    cartRequestPending.current = true;
    setIsAddingToCart(true);
    setToast(null);

    try {
      const imageUrl = selectedVariant.images?.[0] || product.image;

      await customerCartService.addItem({
        userId,
        item: {
          productId: product._id,
          sku: selectedVariant.sku,
          variantSlug: selectedVariant.slug,
          productName: `${product.name} ${selectedVariant.storage} ${selectedVariant.color}`,
          imageUrl,
          quantity: 1,
          price: selectedVariant.price,
        },
      });

      showToast({
        kind: 'success',
        title: 'Thêm vào giỏ hàng thành công!',
        message: `${product.name} · ${selectedVariant.storage} · ${selectedVariant.color}`,
        action: { label: 'Xem giỏ hàng', href: '/customer/cart' },
      });
      window.dispatchEvent(new Event('cart-updated'));
    } catch (error: unknown) {
      const status = getHttpStatus(error);
      const uncertain = status === undefined || status === 408 || status >= 500;
      const message = getErrorMessage(error, 'Cart Service', 'Không thể thêm sản phẩm vào giỏ hàng.');
      showToast({
        kind: 'error',
        title: uncertain ? 'Chưa thể xác nhận thêm vào giỏ' : 'Không thể thêm vào giỏ hàng',
        message: uncertain ? `${message} Vui lòng kiểm tra giỏ hàng trước khi thử lại.` : message,
        action: status === 401
          ? { label: 'Đăng nhập lại', href: '/customer/login' }
          : uncertain ? { label: 'Kiểm tra giỏ hàng', href: '/customer/cart' } : undefined,
      });
    } finally {
      cartRequestPending.current = false;
      setIsAddingToCart(false);
    }
  }

  if (!variants.length || !selectedVariant) {
    return (
      <main className="min-h-screen bg-[#f5f8fa] px-4 py-12">
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Monitor size={30} /></div>
          <h1 className="text-xl font-bold text-slate-900">Sản phẩm chưa có phiên bản</h1>
          <p className="mt-2 text-sm text-slate-500">{product.name} hiện chưa có phiên bản để hiển thị.</p>
          <Link href="/customer/product-category/may-tinh-bang" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800"><ChevronLeft size={17} /> Xem danh sách máy tính bảng</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f8fa] pb-8 [color-scheme:light]">
      {toast && <TabletToast key={toastVersion} toast={toast} onClose={() => setToast(null)} />}
      <style>{`
        @keyframes tabletDetailEnter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @media (prefers-reduced-motion: no-preference) {
          .tablet-detail-enter { animation: tabletDetailEnter 320ms ease-out both; }
        }
        .tablet-thumbnails { scrollbar-width: thin; scrollbar-color: #99cfcb transparent; }
      `}</style>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <Link href="/customer/home" className="inline-flex items-center gap-1.5 transition-colors hover:text-teal-700"><House size={15} /> Trang chủ</Link>
          <ChevronRight size={14} className="text-slate-300" />
          <Link href="/customer/product-category/may-tinh-bang" className="transition-colors hover:text-teal-700">Máy tính bảng</Link>
          <ChevronRight size={14} className="text-slate-300" />
          <span aria-current="page" className="font-semibold text-slate-800">{product.name}</span>
        </nav>

        <div className="tablet-detail-enter mb-8 grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-7">
          {/* Hình ảnh */}
          <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-5">
            <div className="group rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-gradient-to-br from-[#f2f9f8] via-white to-[#f5f8fa]">
                {hasPromotion && (
                  <span className="absolute left-4 top-4 z-10 rounded-full bg-rose-500 px-3 py-1.5 text-xs font-bold text-white shadow-md">
                    {discountLabel}
                  </span>
                )}

                <img
                  key={`${selectedVariant.sku}-${currentImage}`}
                  src={`/product/tablet/${currentImage}`}
                  alt={`${product.name} ${selectedVariant.color}`}
                  onError={(event) => {
                    const image = event.currentTarget;
                    if (image.dataset.fallbackApplied === 'true') return;
                    image.dataset.fallbackApplied = 'true';
                    image.src = `/product/tablet/${product.image}`;
                  }}
                  className="h-full w-full object-contain p-6 motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105 sm:p-8"
                />
                {images.length > 1 && (
                  <>
                    <button type="button" aria-label="Ảnh trước" onClick={() => setSelectedImageIndex((imageIndex + images.length - 1) % images.length)} className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-600 shadow-sm transition hover:bg-teal-50 hover:text-teal-700"><ChevronLeft size={20} /></button>
                    <button type="button" aria-label="Ảnh tiếp theo" onClick={() => setSelectedImageIndex((imageIndex + 1) % images.length)} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-600 shadow-sm transition hover:bg-teal-50 hover:text-teal-700"><ChevronRight size={20} /></button>
                    <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">{imageIndex + 1} / {images.length}</span>
                  </>
                )}
              </div>

              {images.length > 0 && (
                <div className="tablet-thumbnails mt-4 flex gap-3 overflow-x-auto p-1 pb-3">
                  {images.map((image, index) => {
                    const isSelected = index === imageIndex;

                    return (
                      <button
                        key={`${image}-${index}`}
                        type="button"
                        onClick={() => setSelectedImageIndex(index)}
                        aria-label={`Xem ảnh ${index + 1}`}
                        aria-pressed={isSelected}
                        className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-slate-50 transition-all duration-200 hover:shadow-md ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-600/15'
                            : 'border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        <img
                          src={`/product/tablet/${image}`}
                          alt={`${product.name} ${index + 1}`}
                          loading="lazy"
                          className="h-full w-full object-contain p-2 transition-transform duration-300 hover:scale-110"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Thông tin sản phẩm */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
              <div className="border-b border-slate-100 pb-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                    Máy tính bảng
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                    <Sparkles size={13} />
                    Sản phẩm nổi bật
                  </span>
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {product.name}
                </h1>

                <p className="mt-2 text-sm text-slate-500">
                  {selectedVariant.storage} · {selectedVariant.color}
                </p>

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Màn hình: {screenSize ?? 'Đang cập nhật'}</span>
                  <span>
                    Công nghệ: {screenTechnology ?? 'Đang cập nhật'}
                  </span>
                </div>
              </div>

              {/* Giá và khuyến mãi */}
              <div className="my-5 rounded-2xl border border-teal-100 bg-gradient-to-br from-[#ecf8f5] via-[#f5fbfa] to-white p-5 sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {promotionLoading || promotionError ? "Giá niêm yết" : "Giá bán"}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <p className="text-3xl font-bold tracking-tight text-teal-800 sm:text-4xl">
                    {selectedVariant
                      ? formatPrice(hasPromotion ? finalPrice : originalPrice)
                      : 'Liên hệ'}
                  </p>

                  {hasPromotion && (
                    <>
                      <span className="text-sm text-slate-400 line-through">
                        {formatPrice(originalPrice)}
                      </span>
                      <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                        {discountLabel}
                      </span>
                    </>
                  )}
                </div>

                {hasPromotion && savedAmount > 0 && (
                  <p className="mt-2 text-sm font-medium text-rose-600">
                    Tiết kiệm {formatPrice(savedAmount)}
                  </p>
                )}

                {promotionLoading && (
                  <p role="status" className="mt-3 flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" /> Đang kiểm tra khuyến mãi...</p>
                )}
                {promotionError && (
                  <div role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <div className="flex items-start gap-2"><AlertCircle size={17} className="mt-0.5 shrink-0" /><div className="min-w-0"><p className="font-semibold">Chưa xác nhận được ưu đãi</p><p className="mt-1 break-words text-xs leading-5">{promotionError} Giá đang hiển thị là giá niêm yết. Vui lòng kiểm tra giá tại giỏ hàng trước khi đặt hàng.</p></div></div>
                    <button type="button" onClick={() => setPromotionAttempt((value) => value + 1)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-amber-100"><RefreshCw size={14} /> Thử tải lại</button>
                  </div>
                )}
                {hasPromotion && promotion?.promotionName && (
                  <p className="mt-2 text-xs font-medium text-rose-600">
                    Khuyến mãi: {promotion.promotionName}
                  </p>
                )}
              </div>

              <div className="border-b border-slate-100 py-5">
                <h3 className="text-sm font-semibold text-slate-800">
                  Bộ nhớ
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Đang chọn: {selectedStorage}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {storageOptions.map((storage) => {
                    const isSelected = storage === selectedStorage;
                    const available = variants.some(
                      (variant) =>
                        variant.storage === storage &&
                        variant.colorSlug === selectedColorSlug,
                    );

                    return (
                      <button
                        key={storage}
                        type="button"
                        disabled={!available || isAddingToCart}
                        onClick={() => handleStorageChange(storage)}
                        aria-pressed={isSelected}
                        className={`relative rounded-xl border px-3 py-2 text-sm font-semibold transition-all duration-200 motion-safe:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50 text-teal-800 shadow-sm'
                            : available
                              ? 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50'
                              : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
                        }`}
                      >
                        {storage}
                        {isSelected && (
                          <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-teal-600 text-white shadow-sm">
                            <Check size={12} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-b border-slate-100 py-5">
                <h3 className="text-sm font-semibold text-slate-800">
                  Màu sắc
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Đang chọn: {selectedVariant.color}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {colorOptions.map(({ colorSlug, color }) => {
                    const isSelected = colorSlug === selectedColorSlug;
                    const available = variants.some(
                      (variant) =>
                        variant.storage === selectedStorage &&
                        variant.colorSlug === colorSlug,
                    );

                    return (
                      <button
                        key={colorSlug}
                        type="button"
                        disabled={!available || isAddingToCart}
                        onClick={() => handleColorChange(colorSlug)}
                        aria-pressed={isSelected}
                        className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 transition-all duration-200 motion-safe:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50 text-teal-800 shadow-sm'
                            : available
                              ? 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50'
                              : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
                        }`}
                      >
                        <span className="text-sm font-medium">{color}</span>
                        {isSelected && (
                          <Check size={15} className="text-teal-700" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SKU */}
              {selectedVariant && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3">
                  <span className="text-xs text-slate-400">Mã sản phẩm</span>
                  <span className="break-all text-xs font-semibold text-slate-700">
                    {selectedVariant.sku}
                  </span>
                </div>
              )}

              {/* Nút thao tác */}
              <div className="mt-5">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isAddingToCart || !selectedVariant}
                  aria-busy={isAddingToCart}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-[#0d9488] text-base font-bold text-white shadow-md shadow-teal-700/15 transition hover:from-teal-800 hover:to-teal-700 hover:shadow-lg active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isAddingToCart ? <LoaderCircle size={20} className="animate-spin" /> : <ShoppingCart size={20} />}
                  {isAddingToCart ? 'Đang thêm sản phẩm...' : 'Thêm vào giỏ hàng'}
                </button>
              </div>

              {/* Chính sách */}
              <div className="mt-5 grid grid-cols-1 gap-2 border-t border-slate-100 pt-5 sm:grid-cols-3">
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs font-medium leading-5 text-slate-600">
                  <ShieldCheck size={17} className="shrink-0 text-teal-700" />
                  Bảo hành chính hãng
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs font-medium leading-5 text-slate-600">
                  <Truck size={17} className="shrink-0 text-teal-700" />
                  Giao hàng toàn quốc
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs font-medium leading-5 text-slate-600">
                  <RotateCcw size={17} className="shrink-0 text-teal-700" />
                  Hỗ trợ đổi trả
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Thông số kỹ thuật */}
        <section className="tablet-detail-enter rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6">
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Thông số kỹ thuật
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Thông tin cấu hình và tính năng chi tiết của máy tính bảng
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <DetailSection
              title="Màn hình"
              subtitle="Kích thước và công nghệ hiển thị"
              defaultOpen
              icon={<Monitor size={18} />}
            >
              <InfoRow label="Công nghệ màn hình" value={screenTechnology} />
              <InfoRow label="Kích thước màn hình" value={screenSize} />
            </DetailSection>

            <DetailSection
              title="Hệ điều hành và CPU"
              subtitle="Nền tảng xử lý và đồ họa"
              icon={<Cpu size={18} />}
            >
              <InfoRow
                label="Hệ điều hành"
                value={product.operatingSystemAndCpu?.operatingSystem}
              />
              <InfoRow label="CPU" value={product.operatingSystemAndCpu?.cpu} />
              <InfoRow
                label="Tốc độ CPU"
                value={product.operatingSystemAndCpu?.cpuSpeed}
              />
              <InfoRow label="GPU" value={product.operatingSystemAndCpu?.gpu} />
            </DetailSection>

            <DetailSection
              title="Bộ nhớ và lưu trữ"
              subtitle="Dung lượng và khả năng mở rộng"
              icon={<MemoryStick size={18} />}
            >
              <InfoRow
                label="RAM"
                value={product.memoryAndStorage?.randomAccessMemory}
              />
              <InfoRow label="Bộ nhớ trong" value={selectedVariant.storage} />
              <InfoRow
                label="Dung lượng khả dụng"
                value={product.memoryAndStorage?.usableStorage}
              />
              <InfoRow
                label="Thẻ nhớ ngoài"
                value={product.memoryAndStorage?.externalMemoryCard}
              />
            </DetailSection>

            <DetailSection
              title="Camera sau"
              subtitle="Chụp ảnh và quay video"
              icon={<Camera size={18} />}
            >
              <InfoRow
                label="Độ phân giải"
                value={product.rearCamera?.rearCameraResolution}
              />
              <InfoList
                label="Quay video"
                value={product.rearCamera?.rearVideoRecording}
              />
              <InfoList
                label="Tính năng camera"
                value={product.rearCamera?.rearCameraFeatures}
              />
              <InfoRow label="Đèn flash" value={product.rearCamera?.rearFlash} />
            </DetailSection>

            <DetailSection
              title="Camera trước"
              subtitle="Camera selfie và gọi video"
              icon={<Camera size={18} />}
            >
              <InfoRow
                label="Độ phân giải"
                value={product.frontCamera?.frontCameraResolution}
              />
              <InfoList
                label="Tính năng camera"
                value={product.frontCamera?.frontCameraFeatures}
              />
            </DetailSection>

            <DetailSection
              title="Pin và sạc"
              subtitle="Dung lượng pin và công nghệ sạc"
              icon={<BatteryCharging size={18} />}
            >
              <InfoRow
                label="Dung lượng pin"
                value={product.batteryAndCharge?.batteryCapacity}
              />
              <InfoRow
                label="Loại pin"
                value={product.batteryAndCharge?.batteryType}
              />
              <InfoRow
                label="Công nghệ pin"
                value={product.batteryAndCharge?.batteryTechnology}
              />
              <InfoRow
                label="Công suất sạc tối đa"
                value={product.batteryAndCharge?.maxChargingPower}
              />
              <InfoRow
                label="Củ sạc đi kèm"
                value={product.batteryAndCharge?.chargerIncluded}
              />
            </DetailSection>

            <DetailSection
              title="Kết nối"
              subtitle="Mạng di động và cổng giao tiếp"
              icon={<Cable size={18} />}
            >
              <InfoRow
                label="Mạng di động"
                value={product.connectivity?.mobileNetwork}
              />
              <InfoRow label="Loại SIM" value={product.connectivity?.simType} />
              <InfoRow
                label="Hỗ trợ nghe gọi"
                value={product.connectivity?.voiceCallSupport}
              />
              <InfoList label="Wi-Fi" value={product.connectivity?.wifi} />
              <InfoList label="Định vị GPS" value={product.connectivity?.gps} />
              <InfoRow
                label="Bluetooth"
                value={product.connectivity?.bluetooth}
              />
              <InfoRow
                label="Cổng kết nối"
                value={product.connectivity?.connectorPort}
              />
              <InfoRow
                label="Jack tai nghe"
                value={product.connectivity?.headphoneJack}
              />
              <InfoRow
                label="Kết nối khác"
                value={product.connectivity?.otherConnectivity}
              />
            </DetailSection>

            <DetailSection
              title="Tiện ích"
              subtitle="Tính năng bổ sung"
              icon={<Laptop size={18} />}
            >
              <InfoList
                label="Tính năng đặc biệt"
                value={product.utilities?.specialFeatures}
              />
              <InfoRow
                label="Kháng nước, bụi"
                value={product.utilities?.waterResistance}
              />
              <InfoRow
                label="Ghi âm"
                value={product.utilities?.audioRecording}
              />
              <InfoRow label="Radio" value={product.utilities?.radio} />
            </DetailSection>

            <DetailSection
              title="Thiết kế và chất liệu"
              subtitle="Kích thước, khối lượng và thời điểm ra mắt"
              icon={<Laptop size={18} />}
            >
              <InfoRow
                label="Chất liệu"
                value={product.designAndMaterials?.materials}
              />
              <InfoRow
                label="Kích thước"
                value={product.designAndMaterials?.dimensions}
              />
              <InfoRow
                label="Khối lượng"
                value={product.designAndMaterials?.weight}
              />
              <InfoRow
                label="Thời điểm ra mắt"
                value={product.designAndMaterials?.releaseDate}
              />
            </DetailSection>
          </div>
        </section>
      </div>
    </main>
  );
}