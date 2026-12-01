// import Link from 'next/link';

// import PhoneProductCard, {
//   type Phone,
//   type PromotionDiscount,
// } from '../../components/PhoneProductCard';

// import LaptopProductCard, {
//   type Laptop,
// } from '../../components/LaptopProductCard';

// import TabletProductCard, {
//   type Tablet,
// } from '../../components/TabletProductCard';

// import ProductFilter from '../../components/ProductFilter';

// import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';
// import { customerProductService } from '@/lib/axios/services/customer-services/product_service';

// type Brand = {
//   _id: string;
//   id: string;
//   image: string;
//   name: string;
//   slug: string;
//   categoryId: string;
// };

// type PageProps = {
//   params: Promise<{ slug: string }>;
//   searchParams: Promise<{ brand?: string }>;
// };

// export default async function ProductCategoryPage({
//   params,
//   searchParams,
// }: PageProps) {
//   const { slug } = await params;
//   const { brand } = await searchParams;

//   const [productData, brandData] = await Promise.all([
//     customerProductService.getProductList(slug, brand),
//     customerProductService.getBrandList(slug),
//   ]);

//   const categoryName =
//     productData?.category?.name || decodeURIComponent(slug);

//   const products = productData?.products || [];
//   const categorySlug = productData?.category?.slug;

//   const brands: Brand[] = brandData?.brands || [];
//   const selectedBrand = brands.find((item) => item.slug === brand);

//   const breadcrumbItems = [
//     { label: 'Trang chủ', href: '/customer' },
//     { label: 'Sản phẩm', href: '/customer/product-category' },
//     { label: categoryName },
//   ];

//   const allProductsHref = `/customer/product-category/${slug}`;

//   let promotions: PromotionDiscount[] = [];

//   const isPromotionCategory = [
//     'dien-thoai-di-dong',
//     'may-tinh-xach-tay',
//     'may-tinh-bang',
//   ].includes(categorySlug ?? '');

//   if (isPromotionCategory) {
//     type ProductWithSkuVariants = {
//       variants?: Array<{
//         sku: string;
//       }>;
//     };

//     const promotionProducts = products as ProductWithSkuVariants[];

//     const allSkus: string[] = [
//       ...new Set(
//         promotionProducts.flatMap((product) =>
//           (product.variants ?? []).map((variant) => variant.sku),
//         ),
//       ),
//     ];

//     if (allSkus.length > 0) {
//       try {
//         promotions =
//           await customerPromotionService.getDirectDiscounts(allSkus);
//       } catch (error) {
//         console.error('Không tải được danh sách khuyến mãi:', error);
//       }
//     }
//   }

//   return (
//     <main className="min-h-screen bg-[#F5F8FA]">
//       <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
//         {/* BREADCRUMB */}
//         <nav
//           aria-label="Breadcrumb"
//           className="mb-6 flex flex-wrap items-center gap-2 text-sm"
//         >
//           {breadcrumbItems.map((item, index) => (
//             <div key={item.label} className="flex items-center gap-2">
//               {index > 0 && (
//                 <span className="select-none text-slate-300">/</span>
//               )}

//               {item.href ? (
//                 <Link
//                   href={item.href}
//                   className="text-slate-500 transition-colors duration-200 hover:text-teal-700"
//                 >
//                   {item.label}
//                 </Link>
//               ) : (
//                 <span className="font-semibold text-slate-800">
//                   {item.label}
//                 </span>
//               )}
//             </div>
//           ))}
//         </nav>

//         {/* BRAND FILTER */}
//         {brands.length > 0 && (
//           <section className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow duration-300 hover:shadow-md sm:p-5">
//             <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
//               <div>
//                 <h2 className="font-bold text-slate-900">
//                   Lọc theo thương hiệu
//                 </h2>
//                 <p className="mt-1 text-sm text-slate-500">
//                   Chọn thương hiệu để thu hẹp danh sách sản phẩm.
//                 </p>
//               </div>

//               <ProductFilter
//                 brands={brands}
//                 productCount={products.length}
//               />
//             </div>

//             <div className="flex flex-wrap gap-3">
//               <Link
//                 href={allProductsHref}
//                 className={`group flex h-11 items-center justify-center rounded-xl border px-5 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 ${
//                   !brand
//                     ? 'border-teal-600 bg-teal-600 text-white shadow-md shadow-teal-600/20'
//                     : 'border-slate-200 bg-white text-slate-600 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700'
//                 }`}
//               >
//                 Tất cả
//               </Link>

//               {[...brands]
//                 .sort((a, b) => Number(a.id) - Number(b.id))
//                 .map((brandItem) => {
//                   const isSelected = brand === brandItem.slug;

//                   return (
//                     <Link
//                       key={brandItem.id}
//                       href={`${allProductsHref}?brand=${encodeURIComponent(
//                         brandItem.slug,
//                       )}`}
//                       aria-label={brandItem.name}
//                       title={brandItem.name}
//                       className={`group flex h-11 min-w-20 items-center justify-center rounded-xl border px-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${
//                         isSelected
//                           ? 'border-teal-500 bg-teal-50 shadow-sm ring-2 ring-teal-100'
//                           : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50/60'
//                       }`}
//                     >
//                       <img
//                         src={`/brand/${brandItem.image}`}
//                         alt={brandItem.name}
//                         className="max-h-6 max-w-20 object-contain transition-transform duration-300 group-hover:scale-110"
//                       />
//                     </Link>
//                   );
//                 })}
//             </div>
//           </section>
//         )}

//         {/* PRODUCT LIST HEADER */}
//         <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
//           <div>
//             <h2 className="text-xl font-bold tracking-tight text-slate-900">
//               Danh sách sản phẩm
//             </h2>
//             <p className="mt-1 text-sm text-slate-500">
//               {selectedBrand
//                 ? `Đang hiển thị sản phẩm thương hiệu ${selectedBrand.name}`
//                 : 'Các sản phẩm hiện có trong danh mục'}
//             </p>
//           </div>

//           <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600">
//             <span className="h-2 w-2 rounded-full bg-teal-500" />
//             Hiển thị
//             <span className="font-bold text-slate-900">
//               {products.length}
//             </span>
//             sản phẩm
//           </div>
//         </div>

//         {/* PRODUCT LIST */}
//         {products.length > 0 ? (
//           <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
//             {categorySlug === 'dien-thoai-di-dong' &&
//               (products as Phone[]).map((phone) => (
//                 <div
//                   key={phone._id}
//                   className="group min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:drop-shadow-[0_12px_16px_rgba(15,23,42,0.10)]"
//                 >
//                   <PhoneProductCard
//                     product={phone}
//                     promotions={promotions}
//                   />
//                 </div>
//               ))}

//             {categorySlug === 'may-tinh-xach-tay' &&
//               (products as Laptop[]).map((laptop) => (
//                 <div
//                   key={laptop._id}
//                   className="group min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:drop-shadow-[0_12px_16px_rgba(15,23,42,0.10)]"
//                 >
//                   <LaptopProductCard
//                     product={laptop}
//                     promotions={promotions}
//                   />
//                 </div>
//               ))}

//             {categorySlug === 'may-tinh-bang' &&
//               (products as Tablet[]).map((tablet) => (
//                 <div
//                   key={tablet._id}
//                   className="group min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:drop-shadow-[0_12px_16px_rgba(15,23,42,0.10)]"
//                 >
//                   <TabletProductCard
//                     product={tablet}
//                     promotions={promotions}
//                   />
//                 </div>
//               ))}
//           </div>
//         ) : (
//           <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center shadow-sm">
//             <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
//               <svg
//                 viewBox="0 0 24 24"
//                 fill="none"
//                 stroke="currentColor"
//                 strokeWidth="1.7"
//                 className="h-8 w-8"
//                 aria-hidden="true"
//               >
//                 <path
//                   strokeLinecap="round"
//                   strokeLinejoin="round"
//                   d="M6 7h12l1 13H5L6 7Z"
//                 />
//                 <path
//                   strokeLinecap="round"
//                   strokeLinejoin="round"
//                   d="M9 9V6a3 3 0 0 1 6 0v3"
//                 />
//               </svg>
//             </div>

//             <h3 className="text-lg font-bold text-slate-900">
//               Chưa có sản phẩm phù hợp
//             </h3>
//             <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
//               Thử chọn thương hiệu khác hoặc quay lại xem tất cả sản phẩm trong
//               danh mục.
//             </p>

//             {brand && (
//               <Link
//                 href={allProductsHref}
//                 className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-lg hover:shadow-teal-700/20"
//               >
//                 Xem tất cả sản phẩm
//                 <span
//                   aria-hidden="true"
//                   className="transition-transform duration-300 group-hover:translate-x-1"
//                 >
//                   →
//                 </span>
//               </Link>
//             )}
//           </div>
//         )}
//       </section>
//     </main>
//   );
// }

import Link from 'next/link';
import { AlertTriangle, House, PackageX, RefreshCw } from 'lucide-react';

import PhoneProductCard, {
  type Phone,
  type PromotionDiscount,
} from '../../components/PhoneProductCard';

import LaptopProductCard, {
  type Laptop,
} from '../../components/LaptopProductCard';

import TabletProductCard, {
  type Tablet,
} from '../../components/TabletProductCard';

import ProductFilter from '../../components/ProductFilter';

import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';
import { customerProductService } from '@/lib/axios/services/customer-services/product_service';

type Brand = {
  _id: string;
  id: string;
  image: string;
  name: string;
  slug: string;
  categoryId: string;
};

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ brand?: string }>;
};

type ServiceName = 'Product Service' | 'Promotion Service';

function getServiceError(error: unknown, service: ServiceName): string {
  const err = error as {
    code?: string;
    response?: { status?: number };
  } | null;
  const status = err?.response?.status;
  const prefix = `${service}${status ? ` · HTTP ${status}` : ''}: `;

  if (status === 408 || status === 504 || ['ECONNABORTED', 'ETIMEDOUT'].includes(err?.code ?? '')) {
    return prefix + 'Dịch vụ phản hồi quá thời gian. Vui lòng thử tải lại.';
  }
  if (status === 502 || status === 503 || ['ERR_NETWORK', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH'].includes(err?.code ?? '')) {
    return prefix + 'Không thể kết nối hoặc nhận phản hồi hợp lệ. Dịch vụ hoặc API Gateway có thể đang tạm gián đoạn.';
  }
  if (status === 401 || status === 403) {
    return prefix + 'Không có quyền truy cập dữ liệu. Vui lòng kiểm tra phiên đăng nhập.';
  }
  if (status === 404) {
    return prefix + 'Không tìm thấy dữ liệu yêu cầu hoặc đường dẫn API.';
  }
  if (status === 429) {
    return prefix + 'Có quá nhiều yêu cầu. Vui lòng thử lại sau.';
  }
  if (status && status >= 500) {
    return prefix + 'Dịch vụ đang gặp lỗi xử lý. Vui lòng thử lại sau.';
  }
  return prefix + 'Không thể tải dữ liệu. Vui lòng thử lại sau.';
}

function RetryLink({ href }: { href: string }) {
  // Điều hướng GET đầy đủ để chạy lại Server Component và các API,
  // giữ nguyên danh mục/thương hiệu, không cần chuyển trang sang Client Component.
  return (
    <a href={href} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-200">
      <RefreshCw className="h-4 w-4" aria-hidden="true" />
      Thử tải lại
    </a>
  );
}

function ServiceWarning({ title, message, description, retryHref }: {
  title: string;
  message: string;
  description: string;
  retryHref: string;
}) {
  return (
    <div role="alert" className="mb-6 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <p className="mt-1 break-words text-sm leading-6 text-amber-800">{message}</p>
          <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
        </div>
      </div>
      <div className="shrink-0"><RetryLink href={retryHref} /></div>
    </div>
  );
}

function ProductLoadError({ message, retryHref }: { message: string; retryHref: string }) {
  return (
    <section role="alert" className="rounded-3xl border border-slate-200 bg-white px-5 py-12 text-center shadow-sm sm:px-10 sm:py-16">
      <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
        <PackageX className="h-9 w-9" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Không thể tải danh sách sản phẩm</h1>
      <div className="mx-auto mt-6 max-w-xl rounded-xl border border-amber-100 bg-amber-50 p-4 text-left">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900">Chi tiết lỗi</p>
            <p className="mt-1 break-words text-sm leading-6 text-amber-800">{message}</p>
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <RetryLink href={retryHref} />
        <Link href="/customer" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
          <House className="h-4 w-4" aria-hidden="true" />
          Về trang chủ
        </Link>
      </div>
    </section>
  );
}

export default async function ProductCategoryPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  const { brand } = await searchParams;

  // Hai API được tải song song nhưng lỗi của từng API được xử lý độc lập.
  const [productResult, brandResult] = await Promise.allSettled([
    customerProductService.getProductList(slug, brand),
    customerProductService.getBrandList(slug),
  ]);

  const productData = productResult.status === 'fulfilled' ? productResult.value : null;
  const brandData = brandResult.status === 'fulfilled' ? brandResult.value : null;

  const productError = productResult.status === 'rejected'
    ? getServiceError(productResult.reason, 'Product Service')
    : !Array.isArray(productData?.products)
      ? 'Product Service: Dữ liệu danh sách sản phẩm trả về không hợp lệ.'
      : '';
  const brandError = brandResult.status === 'rejected'
    ? getServiceError(brandResult.reason, 'Product Service')
    : !Array.isArray(brandData?.brands)
      ? 'Product Service: Dữ liệu danh sách thương hiệu trả về không hợp lệ.'
      : '';

  const categoryName = productData?.category?.name || ({
    'dien-thoai-di-dong': 'Điện thoại di động',
    'may-tinh-xach-tay': 'Máy tính xách tay',
    'may-tinh-bang': 'Máy tính bảng',
  } as Record<string, string>)[slug] || slug;

  const products = Array.isArray(productData?.products) ? productData.products : [];
  const categorySlug = productData?.category?.slug || slug;

  const brands: Brand[] = Array.isArray(brandData?.brands) ? brandData.brands : [];
  const selectedBrand = brands.find((item) => item.slug === brand);

  const breadcrumbItems = [
    { label: 'Trang chủ', href: '/customer' },
    { label: 'Sản phẩm', href: '/customer/product-category' },
    { label: categoryName },
  ];

  const allProductsHref = `/customer/product-category/${slug}`;

  const retryHref = brand
    ? `${allProductsHref}?brand=${encodeURIComponent(brand)}`
    : allProductsHref;

  let promotions: PromotionDiscount[] = [];
  let promotionError = '';

  const isPromotionCategory = [
    'dien-thoai-di-dong',
    'may-tinh-xach-tay',
    'may-tinh-bang',
  ].includes(categorySlug ?? '');

  if (!productError && isPromotionCategory) {
    type ProductWithSkuVariants = {
      variants?: Array<{
        sku: string;
      }>;
    };

    const promotionProducts = products as ProductWithSkuVariants[];

    const allSkus: string[] = [
      ...new Set(
        promotionProducts.flatMap((product) =>
          (product.variants ?? []).map((variant) => variant.sku),
        ),
      ),
    ];

    if (allSkus.length > 0) {
      try {
        const result = await customerPromotionService.getDirectDiscounts(allSkus);
        if (!Array.isArray(result)) {
          promotionError = 'Promotion Service: Dữ liệu khuyến mãi trả về không hợp lệ.';
        } else {
          promotions = result;
        }
      } catch (error) {
        promotionError = getServiceError(error, 'Promotion Service');
      }
    }
  }

  return (
    <main className="min-h-screen bg-[#F5F8FA]">
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* BREADCRUMB */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-2 text-sm"
        >
          {breadcrumbItems.map((item, index) => (
            <div key={item.label} className="flex items-center gap-2">
              {index > 0 && (
                <span className="select-none text-slate-300">/</span>
              )}

              {item.href ? (
                <Link
                  href={item.href}
                  className="text-slate-500 transition-colors duration-200 hover:text-teal-700"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="font-semibold text-slate-800">
                  {item.label}
                </span>
              )}
            </div>
          ))}
        </nav>

        {productError ? (
          <ProductLoadError message={productError} retryHref={retryHref} />
        ) : (
          <>
            {brandError && (
              <ServiceWarning
                title="Không thể tải bộ lọc thương hiệu"
                message={brandError}
                description="Bạn vẫn có thể xem danh sách sản phẩm hiện tại."
                retryHref={retryHref}
              />
            )}
            {promotionError && (
              <ServiceWarning
                title="Chưa tải được thông tin khuyến mãi"
                message={promotionError}
                description="Sản phẩm vẫn được hiển thị; giá và ưu đãi có thể chưa đầy đủ. Vui lòng kiểm tra giá trước khi đặt hàng."
                retryHref={retryHref}
              />
            )}
            {brandError && brand && (
              <Link href={allProductsHref} className="mb-5 inline-flex rounded-xl border border-teal-200 bg-white px-4 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50">
                Bỏ lọc thương hiệu
              </Link>
            )}

            {/* BRAND FILTER */}
            {!brandError && brands.length > 0 && (
              <section className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow duration-300 hover:shadow-md sm:p-5">
                <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-bold text-slate-900">
                      Lọc theo thương hiệu
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Chọn thương hiệu để thu hẹp danh sách sản phẩm.
                    </p>
                  </div>

                  <ProductFilter
                    brands={brands}
                    productCount={products.length}
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <Link
                    href={allProductsHref}
                    className={`group flex h-11 items-center justify-center rounded-xl border px-5 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 ${
                      !brand
                        ? 'border-teal-600 bg-teal-600 text-white shadow-md shadow-teal-600/20'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700'
                    }`}
                  >
                    Tất cả
                  </Link>

                  {[...brands]
                    .sort((a, b) => Number(a.id) - Number(b.id))
                    .map((brandItem) => {
                      const isSelected = brand === brandItem.slug;

                      return (
                        <Link
                          key={brandItem.id}
                          href={`${allProductsHref}?brand=${encodeURIComponent(
                            brandItem.slug,
                          )}`}
                          aria-label={brandItem.name}
                          title={brandItem.name}
                          className={`group flex h-11 min-w-20 items-center justify-center rounded-xl border px-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${
                            isSelected
                              ? 'border-teal-500 bg-teal-50 shadow-sm ring-2 ring-teal-100'
                              : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50/60'
                          }`}
                        >
                          <img
                            src={`/brand/${brandItem.image}`}
                            alt={brandItem.name}
                            className="max-h-6 max-w-20 object-contain transition-transform duration-300 group-hover:scale-110"
                          />
                        </Link>
                      );
                    })}
                </div>
              </section>
            )}

            {/* PRODUCT LIST HEADER */}
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Danh sách sản phẩm
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedBrand
                    ? `Đang hiển thị sản phẩm thương hiệu ${selectedBrand.name}`
                    : brand
                      ? 'Đang hiển thị sản phẩm theo bộ lọc thương hiệu'
                      : 'Các sản phẩm hiện có trong danh mục'}
                </p>
              </div>

              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-600">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                Hiển thị
                <span className="font-bold text-slate-900">
                  {products.length}
                </span>
                sản phẩm
              </div>
            </div>

            {/* PRODUCT LIST */}
            {products.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
                {categorySlug === 'dien-thoai-di-dong' &&
                  (products as Phone[]).map((phone) => (
                    <div
                      key={phone._id}
                      className="group min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:drop-shadow-[0_12px_16px_rgba(15,23,42,0.10)]"
                    >
                      <PhoneProductCard
                        product={phone}
                        promotions={promotions}
                      />
                    </div>
                  ))}

                {categorySlug === 'may-tinh-xach-tay' &&
                  (products as Laptop[]).map((laptop) => (
                    <div
                      key={laptop._id}
                      className="group min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:drop-shadow-[0_12px_16px_rgba(15,23,42,0.10)]"
                    >
                      <LaptopProductCard
                        product={laptop}
                        promotions={promotions}
                      />
                    </div>
                  ))}

                {categorySlug === 'may-tinh-bang' &&
                  (products as Tablet[]).map((tablet) => (
                    <div
                      key={tablet._id}
                      className="group min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:drop-shadow-[0_12px_16px_rgba(15,23,42,0.10)]"
                    >
                      <TabletProductCard
                        product={tablet}
                        promotions={promotions}
                      />
                    </div>
                  ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center shadow-sm">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    className="h-8 w-8"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 7h12l1 13H5L6 7Z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 9V6a3 3 0 0 1 6 0v3"
                    />
                  </svg>
                </div>

                <h3 className="text-lg font-bold text-slate-900">
                  Chưa có sản phẩm phù hợp
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                  Thử chọn thương hiệu khác hoặc quay lại xem tất cả sản phẩm trong
                  danh mục.
                </p>

                {brand && (
                  <Link
                    href={allProductsHref}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-lg hover:shadow-teal-700/20"
                  >
                    Xem tất cả sản phẩm
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-300 group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </Link>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
