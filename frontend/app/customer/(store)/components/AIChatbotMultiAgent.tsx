// "use client";

// import { useCallback, useEffect, useId, useRef, useState } from "react";
// import type { FormEvent, KeyboardEvent } from "react";
// import axios from "axios";
// import {
//   Bot, X, Send, MessageCircle, Minus, Plus, MessageSquare,
//   Trash2, PanelLeftClose, PanelLeftOpen, LoaderCircle,
//   MoreHorizontal, Pencil, AlertTriangle, Sparkles, RefreshCw,
//   ArrowUpRight, LogIn, ShieldCheck, Check, Mic, MicOff,
//   ShoppingBag, ShoppingCart, Package, MapPin, Wallet, Truck, Store,
// } from "lucide-react";
// import ReactMarkdown from "react-markdown";
// import remarkGfm from "remark-gfm";
// import type { Element, ElementContent, Root } from "hast";
// import {
//   aiServiceMultiAgent,
//   type Conversation,
//   type ConversationMessage,
//   type Approval,
//   type ApprovalStatus,
// } from "@/lib/axios/services/customer-services/ai_service_multi_agent";

// // ==================== MARKDOWN ====================

// function rehypeTableLineBreaks() {
//   return (tree: Root) => {
//     function visit(element: Element, inTableCell = false) {
//       if (element.tagName === "code" || element.tagName === "pre") return;
//       const isCell = inTableCell || element.tagName === "td" || element.tagName === "th";
//       element.children = element.children.flatMap((child): ElementContent[] => {
//         if (child.type === "element") {
//           visit(child, isCell);
//           return [child];
//         }
//         const br = (): Element => ({ type: "element", tagName: "br", properties: {}, children: [] });
//         if (isCell && child.type === "raw" && /^<br[ \t]*\/?[ \t]*>$/i.test(child.value)) return [br()];
//         if (isCell && child.type === "text") {
//           return child.value.split(/<br[ \t]*\/?[ \t]*>/gi).flatMap((value, i): ElementContent[] => [
//             ...(i ? [br()] : []),
//             ...(value ? [{ type: "text" as const, value }] : []),
//           ]);
//         }
//         return [child];
//       });
//     }
//     for (const child of tree.children) if (child.type === "element") visit(child);
//   };
// }

// function MarkdownMessage({ content }: { content: string }) {
//   return (
//     <ReactMarkdown
//       remarkPlugins={[remarkGfm]}
//       rehypePlugins={[rehypeTableLineBreaks]}
//       components={{
//         p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
//         strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
//         h1: ({ children }) => <h1 className="mb-2 mt-3 text-lg font-bold first:mt-0">{children}</h1>,
//         h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-bold first:mt-0">{children}</h2>,
//         h3: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-bold first:mt-0">{children}</h3>,
//         ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
//         ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
//         blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-teal-300 pl-3 text-slate-500">{children}</blockquote>,
//         table: ({ children }) => (
//           <div tabIndex={0} role="region" aria-label="Bảng dữ liệu trong câu trả lời" className="my-3 max-w-full overflow-x-auto rounded-lg border border-slate-200">
//             <table className="w-max min-w-full border-collapse text-left text-xs">{children}</table>
//           </div>
//         ),
//         thead: ({ children }) => <thead className="bg-teal-50 text-slate-800">{children}</thead>,
//         th: ({ children }) => <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2 font-semibold">{children}</th>,
//         td: ({ children }) => <td className="border-b border-slate-100 px-3 py-2 align-top"><div className="max-w-72 whitespace-normal break-words">{children}</div></td>,
//         code: ({ children, className }) => <code className={className ? "text-xs text-inherit" : "rounded bg-slate-100 px-1 py-0.5 text-xs text-inherit"}>{children}</code>,
//         pre: ({ children }) => <pre className="my-2 max-w-full overflow-x-auto rounded-lg bg-slate-900 p-3 text-slate-100 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
//         a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-teal-700 underline underline-offset-2">{children}</a>,
//         hr: () => <hr className="my-3 border-slate-200" />,
//       }}
//     >{content}</ReactMarkdown>
//   );
// }

// // ==================== TYPES / HELPERS ====================

// type Dialog = { type: "rename" | "delete"; conversation: Conversation };
// type Operation = "send" | "resume" | "create" | "rename" | "delete";

// const NEW_TITLE = "Cuộc trò chuyện mới";
// const iconButton = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";
// const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40";

// // ==================== HITL DISPLAY ====================

// const approvalActionLabels: Record<string, string> = {
//   create_order: "đặt hàng",
//   cancel_order: "hủy đơn hàng",
//   add_cart_item: "thêm sản phẩm vào giỏ hàng",
//   update_cart_quantity: "cập nhật số lượng sản phẩm",
//   remove_cart_item: "xóa sản phẩm khỏi giỏ hàng",
//   clear_cart: "xóa toàn bộ giỏ hàng",
//   update_account_information: "cập nhật thông tin tài khoản",
//   update_customer_information: "cập nhật thông tin khách hàng",
//   create_customer_address: "thêm địa chỉ",
//   update_customer_address: "chỉnh sửa địa chỉ",
//   delete_customer_address: "xóa địa chỉ",
//   set_default_customer_address: "thiết lập địa chỉ mặc định",
// };

// const approvalFieldLabels: Record<string, string> = {
//   order_id: "ID đơn hàng",
//   order_code: "Mã đơn hàng",
//   order_total_amount: "Tổng giá trị đơn hàng",
//   product_name: "Tên sản phẩm",
//   sku: "Mã phiên bản (SKU)",
//   quantity: "Số lượng",
//   price: "Đơn giá",
//   total_price: "Thành tiền",
//   user_name: "Tên tài khoản mới",
//   user_phone: "Số điện thoại mới",
//   customer_full_name: "Họ và tên",
//   customer_date_of_birth: "Ngày sinh",
//   customer_gender: "Giới tính",
//   address_id: "Mã địa chỉ",
//   customer_address_id: "Mã địa chỉ",
//   current_address: "Địa chỉ hiện tại",
//   customer_address_line: "Địa chỉ chi tiết",
//   customer_address_ward: "Phường/xã",
//   customer_address_province: "Tỉnh/thành phố",
//   customer_address_default: "Địa chỉ mặc định",
// };

// function formatApprovalValue(key: string, value: unknown): string {
//   if (value === null || value === undefined) return "Chưa có thông tin";
//   if (["order_total_amount", "price", "total_price"].includes(key)) return orderMoney(value);

//   if (key === "customer_gender" && typeof value === "string") {
//     const genders: Record<string, string> = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };
//     return genders[value] ?? value;
//   }

//   if (key === "customer_date_of_birth" && typeof value === "string") {
//     const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
//     if (date) return `${date[3]}/${date[2]}/${date[1]}`;
//   }

//   if (typeof value === "boolean") return value ? "Có" : "Không";

//   if (key === "current_address" && typeof value === "object" && !Array.isArray(value)) {
//     const address = value as Record<string, unknown>;
//     const parts = [address.customer_address_line, address.customer_address_ward, address.customer_address_province]
//       .filter((part): part is string => typeof part === "string" && part.trim().length > 0);
//     if (parts.length) {
//       const defaultStatus = typeof address.customer_address_default === "boolean"
//         ? `\nĐịa chỉ mặc định: ${address.customer_address_default ? "Có" : "Không"}` : "";
//       return parts.join(", ") + defaultStatus;
//     }
//   }

//   if (Array.isArray(value)) return value.map((item) => formatApprovalValue(key, item)).join("\n") || "Không có";
//   if (typeof value === "object") {
//     return Object.entries(value).map(([field, item]) =>
//       `${approvalFieldLabels[field] ?? field}: ${formatApprovalValue(field, item)}`
//     ).join("\n") || "Không có thông tin";
//   }

//   return String(value);
// }

// // ==================== ORDER CONFIRMATION ====================

// const vndFormatter = new Intl.NumberFormat("vi-VN", {
//   style: "currency", currency: "VND", maximumFractionDigits: 2,
// });

// function asRecord(value: unknown): Record<string, unknown> {
//   return value !== null && typeof value === "object" && !Array.isArray(value)
//     ? value as Record<string, unknown> : {};
// }

// function orderText(value: unknown): string {
//   if (typeof value === "string") return value.trim();
//   if (typeof value === "number" && Number.isFinite(value)) return String(value);
//   return "";
// }

// function orderNumber(value: unknown): number | null {
//   if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
//   const number = Number(value);
//   return Number.isFinite(number) && number >= 0 ? number : null;
// }

// function orderMoney(value: unknown): string {
//   const amount = orderNumber(value);
//   return amount === null ? "Chưa có thông tin" : vndFormatter.format(amount);
// }

// // Chỉ nhận diện tin nhắn HITL đặt hàng dạng thô của API hiện tại.
// // Không ẩn phản hồi tư vấn, thông báo lỗi hoặc kết quả đặt hàng thành công.
// function isRawOrderConfirmation(message: ConversationMessage): boolean {
//   if (message.role !== "assistant") return false;
//   const lines = message.content.trim().split(/\r?\n/);
//   const heading = (lines[0] ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
//   if (heading !== "Bạn có xác nhận đặt đơn hàng này không?") return false;
//   const raw = lines.slice(1).join("\n");
//   return ["fulfillmentType", "items", "paymentMethod", "totalAmount"].every((key) =>
//     new RegExp(`^\\s*[-*]\\s+\\*{0,2}${key}\\*{0,2}\\s*:`, "m").test(raw)
//   );
// }

// // Nhận diện đúng payload hủy đơn dạng Markdown thô, không ẩn các phản hồi tra cứu khác.
// function parseRawCancelConfirmation(message: ConversationMessage): Record<string, string> | null {
//   if (message.role !== "assistant") return null;
//   const lines = message.content.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
//   const heading = (lines[0] ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
//   if (/^(?:Bạn có xác nhận hủy đơn hàng(?:\s+[^?]+)? không\?|Xác nhận hủy đơn hàng)$/i.test(heading)) lines.shift();
//   const result: Record<string, string> = {};
//   for (const line of lines) {
//     const match = /^[-*]\s+(order_id|order_code|order_total_amount)\s*:\s*(.+)$/.exec(line.replace(/\*\*/g, ""));
//     if (!match || Object.prototype.hasOwnProperty.call(result, match[1])) return null;
//     result[match[1]] = match[2].trim().replace(/^`|`$/g, "");
//   }
//   if (Object.keys(result).length !== 3 || !/^\d+$/.test(result.order_id ?? "") || !result.order_code || orderNumber(result.order_total_amount) === null) return null;
//   return result;
// }

// function matchesCancelApproval(message: ConversationMessage, approvals: Approval[]): boolean {
//   const raw = parseRawCancelConfirmation(message);
//   if (!raw) return false;
//   return approvals.some((approval) => {
//     if (approval.action !== "cancel_order") return false;
//     const data = asRecord(approval.data);
//     return orderText(data.order_id) === raw.order_id && orderText(data.order_code) === raw.order_code
//       && orderNumber(data.order_total_amount) === orderNumber(raw.order_total_amount);
//   });
// }

// function CancelOrderConfirmation({ data }: { data: unknown }) {
//   const order = asRecord(data);
//   const code = orderText(order.order_code);
//   return <div className="space-y-3">
//     <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50/70 p-3">
//       <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-red-600 ring-1 ring-red-100"><AlertTriangle size={20} /></div>
//       <div className="min-w-0">
//         <p className="text-sm font-semibold text-slate-900">Bạn có muốn hủy đơn hàng này?</p>
//         <p className="mt-1 text-xs leading-5 text-slate-600">Kiểm tra mã đơn hàng và tổng giá trị trước khi xác nhận. Chọn giữ đơn hàng nếu bạn không muốn hủy.</p>
//       </div>
//     </div>
//     <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
//       <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800"><ShoppingBag size={16} className="text-slate-500" /> Thông tin đơn hàng</div>
//       <dl className="space-y-3 p-3">
//         <OrderInfoRow label="Mã đơn hàng" value={code} />
//         <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
//           <dt className="text-xs font-medium text-slate-600">Tổng giá trị đơn hàng</dt>
//           <dd className="text-lg font-bold tracking-tight text-slate-900 tabular-nums">{orderMoney(order.order_total_amount)}</dd>
//         </div>
//       </dl>
//     </div>
//   </div>;
// }

// function OrderInfoRow({ label, value }: { label: string; value: string }) {
//   return <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-xs">
//     <dt className="text-slate-500">{label}</dt>
//     <dd className="min-w-0 break-words text-right font-medium text-slate-800 [overflow-wrap:anywhere]">{value || "Chưa có thông tin"}</dd>
//   </div>;
// }

// function OrderPriceRow({ label, value, discount = false }: { label: string; value: unknown; discount?: boolean }) {
//   const amount = orderNumber(value);
//   return <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs sm:text-sm">
//     <dt className="text-slate-600">{label}</dt>
//     <dd className={`font-medium tabular-nums ${discount && amount !== null && amount > 0 ? "text-emerald-700" : "text-slate-800"}`}>
//       {discount && amount !== null && amount > 0 ? "−" : ""}{orderMoney(value)}
//     </dd>
//   </div>;
// }

// function OrderConfirmation({ data }: { data: unknown }) {
//   const order = asRecord(data);
//   const items = Array.isArray(order.items) ? order.items.map(asRecord) : [];
//   const calculated = Array.isArray(order.calculatedProducts) ? order.calculatedProducts.map(asRecord) : [];
//   const pickup = order.fulfillmentType === "STORE_PICKUP";
//   const delivery = order.fulfillmentType === "HOME_DELIVERY";
//   const fulfillment = pickup ? "Nhận tại cửa hàng" : delivery ? "Giao hàng tận nơi" : "Chưa xác định hình thức nhận hàng";
//   const address = [order.addressLine, order.ward, order.province].map(orderText).filter(Boolean).join(", ");
//   const branch = orderText(order.branchId);
//   const paymentLabels: Record<string, string> = {
//     COD: "Thanh toán khi nhận hàng", MOMO: "Ví MoMo", VNPAY: "Thanh toán qua VNPAY",
//   };
//   const payment = paymentLabels[orderText(order.paymentMethod)] ?? "Chưa xác định phương thức thanh toán";
//   const originalSubtotal = orderNumber(order.originalSubtotal);
//   const subtotal = orderNumber(order.subtotal);
//   const discountAmount = orderNumber(order.discountAmount);
//   const couponDiscount = orderNumber(order.couponDiscountAmount);
//   // subtotal đã trừ khuyến mãi trực tiếp; không trừ lại coupon hai lần.
//   const directDiscount = originalSubtotal !== null && subtotal !== null && originalSubtotal >= subtotal
//     ? originalSubtotal - subtotal
//     : discountAmount !== null && couponDiscount !== null && discountAmount >= couponDiscount
//       ? discountAmount - couponDiscount : null;
//   const total = orderNumber(order.totalAmount) ?? orderNumber(order.expectedTotalAmount);
//   const coupon = orderText(order.couponId);
//   const FulfillmentIcon = pickup ? Store : Truck;
//   const incomplete = !items.length || total === null || (!pickup && !delivery) || !address
//     || !orderText(order.recipientName) || !orderText(order.recipientPhone)
//     || !paymentLabels[orderText(order.paymentMethod)] || (pickup && !branch);

//   return <div className="space-y-3">
//     <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
//       <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2.5">
//         <h4 className="flex items-center gap-2 text-xs font-semibold text-slate-800"><ShoppingBag size={16} className="text-teal-700" /> Sản phẩm đặt mua</h4>
//         <span className="text-xs text-slate-500">{items.length} dòng sản phẩm</span>
//       </div>
//       {items.length ? <div className="divide-y divide-slate-100">
//         {items.map((item, index) => {
//           const sku = orderText(item.sku);
//           const quote = sku ? calculated.find((entry) => orderText(entry.sku) === sku) : undefined;
//           const unitPrice = orderNumber(quote?.price);
//           const quantity = orderNumber(item.quantity);
//           const options = [item.storage, item.ram, item.ssd, item.color].map(orderText).filter(Boolean).join(" · ");
//           return <div key={`${sku}-${index}`} className="flex min-w-0 items-start gap-3 p-3">
//             <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700"><Package size={21} /></div>
//             <div className="min-w-0 flex-1">
//               <p className="break-words text-sm font-semibold leading-5 text-slate-900">{orderText(item.productName) || "Sản phẩm chưa xác định"}</p>
//               {options && <p className="mt-1 break-words text-xs text-slate-600">{options}</p>}
//               {/* API hiện tại chỉ có SKU, chưa trả riêng tên phiên bản. */}
//               {sku && <p className="mt-1 break-all text-[10px] leading-4 text-slate-500">Mã phiên bản: {sku}</p>}
//               <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
//                 <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">Số lượng: {quantity !== null && quantity > 0 ? quantity : "Chưa xác định"}</span>
//                 <span className="text-xs font-semibold tabular-nums text-slate-800">{unitPrice === null ? "Chưa có giá gốc" : `${orderMoney(unitPrice)}/chiếc`}</span>
//               </div>
//               {orderText(quote?.promotionName) && <p className="mt-1.5 break-words text-[11px] leading-4 text-emerald-700">{orderText(quote?.promotionName)}</p>}
//             </div>
//           </div>;
//         })}
//       </div> : <p className="p-3 text-xs text-slate-500">Chưa có thông tin sản phẩm.</p>}
//     </div>

//     <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
//       <h4 className="flex items-center gap-2 text-xs font-semibold text-slate-800"><MapPin size={16} className="text-teal-700" /> Thông tin nhận hàng</h4>
//       <dl className="space-y-2">
//         <OrderInfoRow label="Người nhận" value={orderText(order.recipientName)} />
//         <OrderInfoRow label="Số điện thoại" value={orderText(order.recipientPhone)} />
//       </dl>
//       <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-2.5">
//         <FulfillmentIcon size={18} className="mt-0.5 shrink-0 text-teal-700" />
//         <div className="min-w-0 flex-1">
//           <p className="text-xs font-semibold text-slate-800">{fulfillment}</p>
//           {pickup && <p className="mt-1 text-xs font-medium text-slate-700">{branch ? `Chi nhánh ${branch}` : "Chưa xác định chi nhánh"}</p>}
//           <p className="mt-1 break-words text-xs leading-5 text-slate-600">{address || "Chưa có địa chỉ"}</p>
//         </div>
//       </div>
//       <div className="flex items-center gap-2.5 border-t border-slate-100 pt-3 text-xs">
//         <Wallet size={17} className="shrink-0 text-teal-700" />
//         <div><p className="text-slate-500">Phương thức thanh toán</p><p className="mt-0.5 font-semibold text-slate-800">{payment}</p></div>
//       </div>
//     </div>

//     <div className="space-y-3 rounded-xl border border-teal-100 bg-teal-50/40 p-3 sm:p-4">
//       <h4 className="text-xs font-semibold text-slate-800">Chi tiết thanh toán</h4>
//       <dl className="space-y-2">
//         <OrderPriceRow label="Tạm tính theo giá gốc" value={originalSubtotal} />
//         <OrderPriceRow label="Khuyến mãi trực tiếp" value={directDiscount} discount />
//         <OrderPriceRow label={coupon ? `Coupon (mã ${coupon})` : "Giảm giá coupon"} value={couponDiscount} discount />
//         <OrderPriceRow label="Phí vận chuyển" value={order.shippingFee} />
//       </dl>
//       <div className="border-t border-teal-200/80 pt-3">
//         <div className="flex flex-wrap items-baseline justify-between gap-2">
//           <span className="text-sm font-semibold text-slate-800">Tổng thanh toán</span>
//           <span className="text-xl font-bold tracking-tight text-teal-800 tabular-nums">{orderMoney(total)}</span>
//         </div>
//         {discountAmount !== null && discountAmount > 0 && <p className="mt-1 text-right text-xs font-medium text-emerald-700">Tiết kiệm {orderMoney(discountAmount)}</p>}
//       </div>
//     </div>
//     {incomplete && <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> Thông tin đơn hàng chưa đầy đủ. Hãy kiểm tra trước khi xác nhận.</p>}
//   </div>;
// }


// // ==================== CART CONFIRMATION ====================

// const cartApprovalUI = {
//   add_cart_item: {
//     title: "Thêm vào giỏ hàng",
//     confirm: "Thêm vào giỏ",
//     description: "Kiểm tra phiên bản, số lượng và đơn giá trước khi thêm.",
//     question: "Bạn có xác nhận thêm sản phẩm vào giỏ hàng không?",
//     fields: ["product_name", "sku", "quantity", "price", "total_price"],
//     icon: ShoppingCart,
//     destructive: false,
//   },
//   update_cart_quantity: {
//     title: "Cập nhật số lượng",
//     confirm: "Lưu số lượng",
//     description: "Số lượng bên dưới là số lượng mới của sản phẩm trong giỏ hàng.",
//     question: "Bạn có xác nhận cập nhật số lượng sản phẩm không?",
//     fields: ["sku", "quantity"],
//     icon: Pencil,
//     destructive: false,
//   },
//   remove_cart_item: {
//     title: "Xóa sản phẩm",
//     confirm: "Xóa sản phẩm",
//     description: "Toàn bộ số lượng của phiên bản này sẽ được xóa khỏi giỏ hàng.",
//     question: "Bạn có xác nhận xóa sản phẩm khỏi giỏ hàng không?",
//     fields: ["sku"],
//     icon: Trash2,
//     destructive: true,
//   },
//   clear_cart: {
//     title: "Xóa toàn bộ giỏ hàng",
//     confirm: "Xóa giỏ hàng",
//     description: "Tất cả sản phẩm trong giỏ hàng sẽ bị xóa. Thao tác này không hủy các đơn hàng đã đặt.",
//     question: "Bạn có xác nhận xóa toàn bộ sản phẩm trong giỏ hàng không?",
//     fields: [],
//     icon: Trash2,
//     destructive: true,
//   },
// } as const;

// type CartApprovalAction = keyof typeof cartApprovalUI;

// function isCartApprovalAction(action: string): action is CartApprovalAction {
//   return Object.prototype.hasOwnProperty.call(cartApprovalUI, action);
// }

// function isDestructiveApproval(action: string): boolean {
//   return action === "cancel_order" || (isCartApprovalAction(action) && cartApprovalUI[action].destructive);
// }

// function approvalButtonLabel(action: string, approved: boolean): string {
//   if (action === "cancel_order") return approved ? "Xác nhận hủy đơn" : "Giữ đơn hàng";
//   if (isCartApprovalAction(action)) {
//     return approved ? cartApprovalUI[action].confirm : isDestructiveApproval(action) ? "Giữ nguyên" : "Hủy";
//   }
//   return approved ? (action === "create_order" ? "Xác nhận đặt hàng" : "Xác nhận") : "Hủy";
// }

// function cartQuantity(value: unknown): number | null {
//   const quantity = orderNumber(value);
//   return quantity !== null && Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
// }

// // Nhận diện nội dung HITL đã lưu trong lịch sử dựa trên đúng câu hỏi và trường dữ liệu.
// // Không coi phản hồi tra cứu sản phẩm hoặc giỏ hàng thông thường là yêu cầu xác nhận.
// function parseRawCartConfirmation(message: ConversationMessage): { action: CartApprovalAction; data: Record<string, string> } | null {
//   if (message.role !== "assistant") return null;
//   const lines = message.content.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
//   const heading = (lines.shift() ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
//   const action = (Object.keys(cartApprovalUI) as CartApprovalAction[]).find((key) => cartApprovalUI[key].question === heading);
//   if (!action) return null;
//   const fields: readonly string[] = cartApprovalUI[action].fields;
//   const data: Record<string, string> = {};
//   for (const line of lines) {
//     const match = /^[-*]\s+([^:]+):\s*(.+)$/.exec(line.replace(/\*\*/g, ""));
//     if (!match) return null;
//     const label = match[1].trim().replace(/^`|`$/g, "");
//     const key = fields.find((field) => field === label || approvalFieldLabels[field] === label);
//     if (!key || Object.prototype.hasOwnProperty.call(data, key)) return null;
//     const value = match[2].trim().replace(/^`|`$/g, "");
//     if (!value) return null;
//     data[key] = value;
//   }
//   if (fields.length !== Object.keys(data).length) return null;
//   if (fields.includes("quantity") && cartQuantity(data.quantity) === null) return null;
//   if (fields.includes("price") && (orderNumber(data.price) === null || orderNumber(data.total_price) === null)) return null;
//   return { action, data };
// }

// function matchesCartApproval(message: ConversationMessage, approvals: Approval[]): boolean {
//   const raw = parseRawCartConfirmation(message);
//   if (!raw) return false;
//   return approvals.some((approval) => {
//     if (approval.action !== raw.action) return false;
//     const data = asRecord(approval.data);
//     if (Object.keys(data).length !== Object.keys(raw.data).length) return false;
//     return Object.entries(raw.data).every(([key, value]) =>
//       ["quantity", "price", "total_price"].includes(key)
//         ? orderNumber(data[key]) === orderNumber(value)
//         : orderText(data[key]) === value,
//     );
//   });
// }

// function CartConfirmation({ action, data, historical = false }: {
//   action: CartApprovalAction;
//   data: unknown;
//   historical?: boolean;
// }) {
//   const config = cartApprovalUI[action];
//   const cart = asRecord(data);
//   const productName = orderText(cart.product_name);
//   const sku = orderText(cart.sku);
//   const quantity = cartQuantity(cart.quantity);
//   const Icon = config.icon;
//   const adding = action === "add_cart_item";
//   const updating = action === "update_cart_quantity";
//   const clearing = action === "clear_cart";
//   const fields: readonly string[] = config.fields;
//   const incomplete = (!clearing && !sku) || ((adding || updating) && quantity === null)
//     || (adding && (!productName || orderNumber(cart.price) === null || orderNumber(cart.total_price) === null));
//   const extraFields = Object.entries(cart).filter(([key]) => !fields.includes(key) && key !== "product_name");

//   return <div className="space-y-3">
//     {(!historical || clearing) && <div className={`flex items-start gap-3 rounded-xl border p-3 ${config.destructive ? "border-red-100 bg-red-50/60" : "border-teal-100 bg-teal-50/50"}`}>
//       <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white ${config.destructive ? "text-red-600 ring-1 ring-red-100" : "text-teal-700 ring-1 ring-teal-100"}`}><Icon size={20} /></div>
//       <div className="min-w-0 flex-1">
//         <p className="text-sm font-semibold text-slate-900">{clearing ? "Toàn bộ sản phẩm trong giỏ hàng" : config.title}</p>
//         <p className="mt-1 text-xs leading-5 text-slate-600">{historical && clearing ? "Phạm vi yêu cầu: toàn bộ giỏ hàng." : config.description}</p>
//       </div>
//     </div>}
//     {!clearing && <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
//       <div className="flex min-w-0 items-start gap-3 p-3">
//         <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Package size={21} /></div>
//         <div className="min-w-0 flex-1">
//           <p className="break-words text-sm font-semibold leading-5 text-slate-900">{productName || "Sản phẩm trong giỏ hàng"}</p>
//           <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">Mã phiên bản (SKU)</p>
//           <p className="mt-0.5 break-all text-xs leading-5 text-slate-700">{sku || "Chưa có thông tin"}</p>
//         </div>
//       </div>
//       {(adding || updating) && <div className="border-t border-slate-100 px-3 py-3">
//         <div className="flex items-center justify-between gap-3">
//           <span className="text-xs font-medium text-slate-600">{adding ? "Số lượng thêm" : "Số lượng mới"}</span>
//           <span className="rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-bold text-teal-800 tabular-nums">{quantity === null ? "Chưa xác định" : `${quantity} sản phẩm`}</span>
//         </div>
//         {adding && <dl className="mt-3"><OrderPriceRow label="Đơn giá" value={cart.price} /></dl>}
//       </div>}
//       {adding && <div className="border-t border-teal-100 bg-teal-50/50 px-3 py-3">
//         <div className="flex flex-wrap items-baseline justify-between gap-2">
//           <span className="text-xs font-semibold text-slate-700">Thành tiền sản phẩm thêm</span>
//           <span className="text-lg font-bold tracking-tight text-teal-800 tabular-nums">{orderMoney(cart.total_price)}</span>
//         </div>
//         <p className="mt-1 text-[11px] leading-4 text-slate-500">Theo giá gốc, chưa áp dụng khuyến mãi hoặc coupon.</p>
//       </div>}
//     </div>}
//     {extraFields.length > 0 && <dl className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
//       {extraFields.map(([key, value]) => <OrderInfoRow key={key} label={approvalFieldLabels[key] ?? key} value={formatApprovalValue(key, value)} />)}
//     </dl>}
//     {incomplete && <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> Thông tin sản phẩm chưa đầy đủ. Hãy kiểm tra lại.</p>}
//   </div>;
// }

// function errorMessage(error: unknown, fallback: string): string {
//   if (axios.isAxiosError(error)) {
//     const status = error.response?.status;
//     if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
//     const data = error.response?.data;
//     if (typeof data?.detail === "string") return data.detail;
//     if (typeof data?.message === "string") return data.message;
//     if (status === 403) return "Bạn không có quyền sử dụng Multi-Agent.";
//     if (status === 409) return "Cuộc trò chuyện đang được xử lý hoặc lượt trước chưa hoàn tất.";
//     if (status === 422) return "Thông tin gửi lên chưa hợp lệ.";
//     if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "Yêu cầu quá thời gian chờ. Hãy kiểm tra lịch sử trước khi gửi lại.";
//     if (!error.response) return "Không thể kết nối đến Multi-Agent Service.";
//   }
//   return error instanceof Error && error.message ? error.message : fallback;
// }

// function isUnauthorized(error: unknown) {
//   return axios.isAxiosError(error) && error.response?.status === 401;
// }

// function timeLabel(value: string) {
//   const date = new Date(value);
//   return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
// }

// // SessionStorage chỉ dùng để nhận diện trạng thái đăng nhập trên giao diện.
// // Backend xác thực và lấy user_id từ JWT; không gửi userId vào các API.
// function readSessionUser() {
//   return typeof window === "undefined" ? "" : (sessionStorage.getItem("userId") ?? "").trim();
// }

// // ==================== WEB SPEECH API ====================

// // Khai báo kiểu cục bộ vì SpeechRecognition chưa có trong mọi phiên bản lib.dom.
// type BrowserSpeechResult = { readonly isFinal: boolean; readonly 0: { transcript: string } };
// type BrowserRecognition = {
//   lang: string;
//   continuous: boolean;
//   interimResults: boolean;
//   maxAlternatives: number;
//   onresult: ((event: { resultIndex: number; results: ArrayLike<BrowserSpeechResult> }) => void) | null;
//   onerror: ((event: { error: string }) => void) | null;
//   onend: (() => void) | null;
//   start: () => void;
//   stop: () => void;
//   abort: () => void;
// };

// type SpeechWindow = Window & {
//   SpeechRecognition?: new () => BrowserRecognition;
//   webkitSpeechRecognition?: new () => BrowserRecognition;
// };

// function getRecognitionConstructor() {
//   if (typeof window === "undefined") return undefined;
//   const browser = window as SpeechWindow;
//   return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
// }

// function speechError(code: string) {
//   switch (code) {
//     case "not-allowed":
//     case "service-not-allowed": return "Không được cấp quyền microphone hoặc dịch vụ nhận diện không khả dụng.";
//     case "audio-capture": return "Không tìm thấy microphone. Vui lòng kiểm tra thiết bị.";
//     case "no-speech": return "Chưa nhận diện được giọng nói. Vui lòng thử lại.";
//     case "network": return "Không thể kết nối dịch vụ nhận diện giọng nói.";
//     case "language-not-supported": return "Trình duyệt chưa hỗ trợ nhận diện tiếng Việt.";
//     default: return "Không thể nhận diện giọng nói. Vui lòng thử lại.";
//   }
// }

// // ==================== FLOATING CHATBOT ====================

// export default function AIChatbotMultiAgent() {
//   const [isOpen, setIsOpen] = useState(false);
//   const [hasOpened, setHasOpened] = useState(false);
//   const [sessionUser, setSessionUser] = useState("");
//   const panelId = useId();

//   useEffect(() => {
//     const sync = () => setSessionUser(readSessionUser());
//     sync();
//     window.addEventListener("storage", sync);
//     window.addEventListener("focus", sync);
//     document.addEventListener("visibilitychange", sync);
//     window.addEventListener("customer-profile-updated", sync);
//     return () => {
//       window.removeEventListener("storage", sync);
//       window.removeEventListener("focus", sync);
//       document.removeEventListener("visibilitychange", sync);
//       window.removeEventListener("customer-profile-updated", sync);
//     };
//   }, []);

//   function toggleChat() {
//     setSessionUser(readSessionUser());
//     setHasOpened(true);
//     setIsOpen((previous) => !previous);
//   }

//   return (
//     <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
//       {hasOpened && (
//         <div hidden={!isOpen}>
//           <ChatPanel key={sessionUser || "guest"} id={panelId} sessionUser={sessionUser} isOpen={isOpen} onClose={() => setIsOpen(false)} />
//         </div>
//       )}
//       <button type="button" onClick={toggleChat} aria-label={isOpen ? "Đóng Multi-Agent" : "Mở Multi-Agent"} aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
//         className="group flex h-14 items-center gap-2.5 rounded-2xl bg-teal-700 px-4 text-white shadow-xl shadow-teal-900/20 transition hover:-translate-y-0.5 hover:bg-teal-800 active:translate-y-0">
//         {isOpen ? <X size={22} /> : <MessageCircle size={24} />}
//         <span className="hidden text-sm font-semibold sm:inline">{isOpen ? "Đóng chat" : "Trợ lý AI"}</span>
//       </button>
//     </div>
//   );
// }

// // ==================== CHAT PANEL ====================

// function ChatPanel({ id, sessionUser, isOpen, onClose }: { id: string; sessionUser: string; isOpen: boolean; onClose: () => void }) {
//   const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 640);
//   const [conversations, setConversations] = useState<Conversation[]>([]);
//   const [activeId, setActiveId] = useState<string | null>(null);
//   const [messages, setMessages] = useState<ConversationMessage[]>([]);
//   const [input, setInput] = useState("");
//   const [recognitionSupported, setRecognitionSupported] = useState(false);
//   const [listening, setListening] = useState(false);
//   const [stoppingMic, setStoppingMic] = useState(false);
//   const [interimTranscript, setInterimTranscript] = useState("");
//   const [voiceError, setVoiceError] = useState("");
//   const recognitionRef = useRef<BrowserRecognition | null>(null);
//   const [approvals, setApprovals] = useState<Approval[]>([]);
//   const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | null>(null);
//   const [decisions, setDecisions] = useState<Record<string, boolean>>({});
//   const [loadingList, setLoadingList] = useState(Boolean(sessionUser));
//   const [loadingMessages, setLoadingMessages] = useState(false);
//   const [loadedId, setLoadedId] = useState<string | null>(null);
//   const [listError, setListError] = useState("");
//   const [messageError, setMessageError] = useState("");
//   const [historyError, setHistoryError] = useState(false);
//   const [authExpired, setAuthExpired] = useState(false);
//   const [operation, setOperation] = useState<Operation | null>(null);
//   const [pendingMessage, setPendingMessage] = useState("");
//   const [menuId, setMenuId] = useState<string | null>(null);
//   const [dialog, setDialog] = useState<Dialog | null>(null);
//   const [renameTitle, setRenameTitle] = useState("");
//   const [dialogError, setDialogError] = useState("");
//   const [listVersion, setListVersion] = useState(0);
//   const [historyVersion, setHistoryVersion] = useState(0);
//   const lock = useRef(false);
//   const mounted = useRef(false);
//   const scrollRef = useRef<HTMLDivElement>(null);
//   const inputRef = useRef<HTMLTextAreaElement>(null);
//   const dialogTitleId = useId();
//   const renameInputId = useId();

//   const loggedIn = Boolean(sessionUser) && !authExpired;
//   const activeConversation = conversations.find((item) => item.conversation_id === activeId);
//   const busy = Boolean(operation);
//   const historyReady = !activeId || (loadedId === activeId && !loadingMessages && !historyError);
//   const visibleMessages = loadedId === activeId ? messages : [];
//   const canInteract = loggedIn && !busy && !loadingList && !listError && historyReady && !dialog;
//   const canSend = canInteract && (!activeId || approvalStatus === "IDLE") && approvals.length === 0;
//   const canResolve = canInteract && Boolean(activeId) && approvalStatus === "WAITING_CONFIRMATION" && approvals.length > 0;
//   const hasOrderApproval = approvals.some((approval) => approval.action === "create_order");
//   const singleOrderApproval = approvals.length === 1 && hasOrderApproval;
//   const singleCancelApproval = approvals.length === 1 && approvals[0].action === "cancel_order";
//   const singleCartAction = approvals.length === 1 && isCartApprovalAction(approvals[0].action)
//     ? approvals[0].action : null;
//   const singleCartApproval = singleCartAction !== null;
//   const singleDestructiveApproval = approvals.length === 1 && isDestructiveApproval(approvals[0].action);
//   const singleSpecialApproval = singleOrderApproval || singleCancelApproval || singleCartApproval;
//   const ApprovalIcon = singleCartAction ? cartApprovalUI[singleCartAction].icon : singleCancelApproval ? X : singleOrderApproval ? ShoppingBag : ShieldCheck;

//   useEffect(() => {
//     mounted.current = true;
//     return () => { mounted.current = false; };
//   }, []);

//   // VOICE - SPEECH TO TEXT
//   useEffect(() => {
//     setRecognitionSupported(Boolean(getRecognitionConstructor()));
//   }, []);

//   const cancelRecognition = useCallback(() => {
//     const recognition = recognitionRef.current;
//     recognitionRef.current = null;
//     if (recognition) {
//       recognition.onresult = null;
//       recognition.onerror = null;
//       recognition.onend = null;
//       try { recognition.abort(); } catch { /* Đã kết thúc */ }
//     }
//     setListening(false);
//     setStoppingMic(false);
//     setInterimTranscript("");
//   }, []);

//   // Dừng nhận diện giọng nói khi đổi hội thoại, đóng chat hoặc mất quyền thao tác.
//   useEffect(() => {
//     cancelRecognition();
//     setVoiceError("");
//   }, [activeId, isOpen, loggedIn, cancelRecognition]);

//   useEffect(() => {
//     if (!canSend) cancelRecognition();
//   }, [canSend, cancelRecognition]);

//   useEffect(() => {
//     const onVisibilityChange = () => {
//       if (document.hidden) cancelRecognition();
//     };
//     document.addEventListener("visibilitychange", onVisibilityChange);
//     return () => {
//       document.removeEventListener("visibilitychange", onVisibilityChange);
//       const recognition = recognitionRef.current;
//       recognitionRef.current = null;
//       if (recognition) {
//         recognition.onresult = null; recognition.onerror = null; recognition.onend = null;
//         try { recognition.abort(); } catch { /* Đã kết thúc */ }
//       }
//     };
//   }, [cancelRecognition]);

//   function toggleMicrophone() {
//     if (recognitionRef.current) {
//       if (stoppingMic) return;
//       setStoppingMic(true);
//       try { recognitionRef.current.stop(); }
//       catch { cancelRecognition(); }
//       return;
//     }
//     if (!isOpen || !canSend || lock.current || readSessionUser() !== sessionUser) return;
//     setVoiceError("");
//     const Recognition = getRecognitionConstructor();
//     if (!Recognition) { setVoiceError("Trình duyệt không hỗ trợ nhập giọng nói. Bạn vẫn có thể nhập văn bản."); return; }
//     if (!window.isSecureContext) { setVoiceError("Microphone cần HTTPS hoặc localhost."); return; }
//     try {
//       const recognition = new Recognition();
//       recognition.lang = "vi-VN";
//       recognition.continuous = false;
//       recognition.interimResults = true;
//       recognition.maxAlternatives = 1;
//       recognitionRef.current = recognition;
//       setListening(true);
//       setStoppingMic(false);
//       setInterimTranscript("");
//       recognition.onresult = (event) => {
//         if (recognitionRef.current !== recognition || readSessionUser() !== sessionUser) return;
//         let finalText = "";
//         let interimText = "";
//         for (let i = event.resultIndex; i < event.results.length; i++) {
//           const result = event.results[i];
//           if (result.isFinal) finalText += ` ${result[0].transcript}`;
//           else interimText += ` ${result[0].transcript}`;
//         }
//         if (finalText.trim()) setInput((previous) => [previous.trimEnd(), finalText.trim()].filter(Boolean).join(" "));
//         setInterimTranscript(interimText.trim());
//       };
//       recognition.onerror = (event) => {
//         if (recognitionRef.current !== recognition) return;
//         if (event.error !== "aborted") setVoiceError(speechError(event.error));
//         cancelRecognition();
//       };
//       recognition.onend = () => {
//         if (recognitionRef.current !== recognition) return;
//         recognitionRef.current = null;
//         setListening(false); setStoppingMic(false); setInterimTranscript("");
//         inputRef.current?.focus();
//       };
//       recognition.start();
//     } catch {
//       cancelRecognition();
//       setVoiceError("Không thể bật microphone. Vui lòng kiểm tra quyền truy cập.");
//     }
//   }

//   // 1. GET - LIST CONVERSATIONS
//   useEffect(() => {
//     if (!loggedIn) {
//       setConversations([]); setActiveId(null); setMessages([]); setLoadedId(null);
//       setInput(""); setPendingMessage(""); setDialog(null); setMenuId(null);
//       setApprovals([]); setApprovalStatus(null); setDecisions({});
//       setLoadingList(false);
//       return;
//     }
//     let cancelled = false;
//     setLoadingList(true); setListError("");
//     async function load() {
//       try {
//         const data = await aiServiceMultiAgent.getConversations();
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (!Array.isArray(data.conversations)) throw new Error("Dữ liệu hội thoại không hợp lệ.");
//         setConversations(data.conversations);
//         setActiveId((current) => current && data.conversations.some((item) => item.conversation_id === current) ? current : data.conversations[0]?.conversation_id ?? null);
//       } catch (error) {
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (isUnauthorized(error)) setAuthExpired(true);
//         setListError(errorMessage(error, "Không thể tải danh sách hội thoại."));
//       } finally {
//         if (!cancelled) setLoadingList(false);
//       }
//     }
//     void load();
//     return () => { cancelled = true; };
//   }, [loggedIn, listVersion, sessionUser]);

//   // 2. GET - CONVERSATION MESSAGES
//   useEffect(() => {
//     if (!loggedIn || !activeId) {
//       setMessages([]); setLoadedId(null); setLoadingMessages(false); setHistoryError(false);
//       setApprovals([]); setApprovalStatus(null); setDecisions({});
//       return;
//     }
//     let cancelled = false;
//     const conversationId = activeId;
//     setLoadingMessages(true); setLoadedId(null); setHistoryError(false); setMessageError("");
//     setApprovals([]); setApprovalStatus(null); setDecisions({});
//     async function load() {
//       try {
//         const data = await aiServiceMultiAgent.getConversationMessages(conversationId);
//         const pending = await aiServiceMultiAgent.getPendingApprovals(conversationId);
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (!Array.isArray(data.messages)) throw new Error("Dữ liệu tin nhắn không hợp lệ.");
//         setMessages(data.messages);
//         setApprovals(pending.approvals); setApprovalStatus(pending.status); setDecisions({});
//         setLoadedId(conversationId);
//       } catch (error) {
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (isUnauthorized(error)) setAuthExpired(true);
//         setHistoryError(true);
//         setMessageError(errorMessage(error, "Không thể tải tin nhắn."));
//       } finally {
//         if (!cancelled) setLoadingMessages(false);
//       }
//     }
//     void load();
//     return () => { cancelled = true; };
//   }, [activeId, loggedIn, historyVersion, sessionUser]);

//   useEffect(() => {
//     const el = scrollRef.current;
//     if (el) el.scrollTop = el.scrollHeight;
//   }, [messages, pendingMessage, operation, loadedId, approvals]);

//   useEffect(() => {
//     if (!menuId) return;
//     const close = () => setMenuId(null);
//     window.addEventListener("click", close);
//     return () => window.removeEventListener("click", close);
//   }, [menuId]);

//   useEffect(() => {
//     if (!dialog) return;
//     const onKey = (event: globalThis.KeyboardEvent) => {
//       if (event.key === "Escape" && !lock.current) { setDialog(null); setDialogError(""); }
//     };
//     window.addEventListener("keydown", onKey);
//     return () => window.removeEventListener("keydown", onKey);
//   }, [dialog]);

//   function stillCurrent() { return mounted.current && readSessionUser() === sessionUser; }
//   function begin(kind: Operation) {
//     if (!loggedIn || lock.current || readSessionUser() !== sessionUser) return false;
//     cancelRecognition();
//     lock.current = true; setOperation(kind); setMenuId(null); return true;
//   }
//   function finish() { lock.current = false; if (mounted.current) setOperation(null); }
//   function report(error: unknown, setter: (value: string) => void, fallback: string) {
//     if (!stillCurrent()) return;
//     if (isUnauthorized(error)) setAuthExpired(true);
//     setter(errorMessage(error, fallback));
//   }
//   function selectConversation(conversationId: string) {
//     if (lock.current || dialog || loadingList || activeId === conversationId) return;
//     cancelRecognition();
//     setActiveId(conversationId); setInput(""); setMessageError(""); setMenuId(null);
//     setLoadedId(null); setApprovals([]); setApprovalStatus(null); setDecisions({});
//     if (window.innerWidth < 640) setSidebarOpen(false);
//   }
//   async function refreshConversations() {
//     try {
//       const data = await aiServiceMultiAgent.getConversations();
//       if (stillCurrent() && Array.isArray(data.conversations)) {
//         setConversations(data.conversations);
//         setListError("");
//       }
//     } catch (error) { report(error, setListError, "Không thể đồng bộ danh sách hội thoại."); }
//   }

//   // 3. POST - CREATE CONVERSATION
//   async function createConversation() {
//     if (loadingList || !historyReady || dialog || !loggedIn || lock.current) return;
//     if (activeId && messages.length === 0 && approvalStatus === "IDLE") { setInput(""); setMessageError(""); inputRef.current?.focus(); return; }
//     if (!begin("create")) return;
//     setListError(""); setMessageError("");
//     try {
//       const data = await aiServiceMultiAgent.createConversation(activeId);
//       if (!stillCurrent()) return;
//       if (!data.conversation_id) throw new Error("API không trả về mã hội thoại.");
//       const now = new Date().toISOString();
//       setConversations((previous) => [{ conversation_id: data.conversation_id, title: data.title || NEW_TITLE, created_at: now, updated_at: now }, ...previous.filter((item) => item.conversation_id !== data.conversation_id)]);
//       setActiveId(data.conversation_id); setInput("");
//       setLoadedId(null); setApprovals([]); setApprovalStatus(null); setDecisions({});
//       if (window.innerWidth < 640) setSidebarOpen(false);
//     } catch (error) { report(error, setListError, "Không thể tạo cuộc trò chuyện."); }
//     finally { finish(); }
//   }

//   // 4. POST - CHAT WITH MULTI AGENT
//   async function sendMessage() {
//     const content = input.trim();
//     if (!content || !canSend || recognitionRef.current || !begin("send")) return;
//     setVoiceError("");
//     const conversationId = activeId;
//     setInput(""); setPendingMessage(content); setMessageError("");
//     try {
//       const data = await aiServiceMultiAgent.chat({ message: content, conversationId });
//       if (!stillCurrent()) return;
//       if (!data.conversation_id || typeof data.message !== "string" || !data.message.trim()) throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
//       const now = new Date().toISOString();
//       const serverId = data.conversation_id;
//       const existing = conversations.find((item) => item.conversation_id === serverId);
//       const newItem: Conversation = {
//         conversation_id: serverId, title: existing && existing.title !== NEW_TITLE ? existing.title : content.slice(0, 50),
//         created_at: existing?.created_at ?? now, updated_at: now,
//       };
//       setConversations((previous) => [newItem, ...previous.filter((item) => item.conversation_id !== serverId)]);
//       const sent: ConversationMessage = { id: crypto.randomUUID(), role: "user", content, created_at: now };
//       const answer: ConversationMessage = { id: crypto.randomUUID(), role: "assistant", content: data.message, created_at: now };
//       setMessages((previous) => [...(conversationId ? previous : []), sent, answer]);
//       setApprovals(data.approvals);
//       setApprovalStatus(data.status === "COMPLETED" ? "IDLE" : "WAITING_CONFIRMATION");
//       setDecisions({});
//       setLoadedId(serverId); setActiveId(serverId); setPendingMessage("");
//       await refreshConversations();
//     } catch (error) {
//       if (stillCurrent()) {
//         setInput(content);
//         report(error, setMessageError, "Multi-Agent chưa thể xử lý yêu cầu.");
//         // Không tự gửi lại: Backend có thể đã thực thi một thao tác ghi.
//         // Với hội thoại chưa có ID, tải lại danh sách để người dùng kiểm tra.
//         if (conversationId) {
//           // Chặn gửi thêm cho tới khi người dùng kiểm tra trạng thái thực tế.
//           setHistoryError(true);
//         } else {
//           setListVersion((v) => v + 1);
//         }
//       }
//     } finally {
//       if (stillCurrent()) setPendingMessage("");
//       finish();
//     }
//   }

//   // HITL: gửi quyết định của khách hàng, không gửi chữ "Xác nhận" vào LLM.
//   async function resolveApprovals(selected: Record<string, boolean>) {
//     if (!activeId || !canResolve) return;
//     if (Object.keys(selected).length !== approvals.length
//       || approvals.some((item) => typeof selected[item.interrupt_id] !== "boolean")) return;
//     if (!begin("resume")) return;

//     const conversationId = activeId;
//     const content = approvals.map((item) => {
//       const label = approvalActionLabels[item.action] ?? "thao tác";
//       const decision = selected[item.interrupt_id] ? "Xác nhận" : "Từ chối";
//       return `${decision} ${label}`;
//     }).join("\n");
//     setPendingMessage(content); setMessageError("");

//     try {
//       const data = await aiServiceMultiAgent.resume(conversationId, selected);
//       if (!stillCurrent()) return;
//       const now = new Date().toISOString();
//       setMessages((previous) => [...previous,
//         { id: crypto.randomUUID(), role: "user", content, created_at: now },
//         { id: crypto.randomUUID(), role: "assistant", content: data.message, created_at: now },
//       ]);
//       setApprovals(data.approvals);
//       setApprovalStatus(data.status === "COMPLETED" ? "IDLE" : "WAITING_CONFIRMATION");
//       setDecisions({}); setPendingMessage("");
//       await refreshConversations();
//     } catch (error) {
//       if (stillCurrent()) {
//         // Không tự động gửi lại quyết định: PATCH có thể đã được thực thi.
//         setHistoryError(true); setDecisions({});
//         report(error, setMessageError, "Chưa xác định được kết quả. Hãy kiểm tra lịch sử trước khi tiếp tục.");
//       }
//     } finally {
//       if (stillCurrent()) setPendingMessage("");
//       finish();
//     }
//   }

//   // 5. PATCH - RENAME CONVERSATION
//   async function confirmRename(event: FormEvent<HTMLFormElement>) {
//     event.preventDefault();
//     const title = renameTitle.trim();
//     if (dialog?.type !== "rename" || !title || title.length > 100 || title === dialog.conversation.title || !begin("rename")) return;
//     setDialogError("");
//     try {
//       const data = await aiServiceMultiAgent.renameConversation(dialog.conversation.conversation_id, title);
//       if (!stillCurrent()) return;
//       setConversations((previous) => previous.map((item) => item.conversation_id === data.conversation_id ? { ...item, title: data.title, updated_at: data.updated_at } : item).sort((a,b) => b.updated_at.localeCompare(a.updated_at)));
//       setDialog(null);
//     } catch (error) { report(error, setDialogError, "Không thể đổi tên cuộc trò chuyện."); }
//     finally { finish(); }
//   }

//   // 6. DELETE - DELETE CONVERSATION
//   async function confirmDelete() {
//     if (dialog?.type !== "delete" || !begin("delete")) return;
//     setDialogError("");
//     const conversationId = dialog.conversation.conversation_id;
//     try {
//       await aiServiceMultiAgent.deleteConversation(conversationId);
//       if (!stillCurrent()) return;
//       const remaining = conversations.filter((item) => item.conversation_id !== conversationId);
//       setConversations(remaining);
//       if (activeId === conversationId) {
//         setActiveId(remaining[0]?.conversation_id ?? null); setMessages([]); setLoadedId(null); setInput(""); setMessageError("");
//         setApprovals([]); setApprovalStatus(null); setDecisions({});
//       }
//       setDialog(null);
//     } catch (error) { report(error, setDialogError, "Không thể xóa cuộc trò chuyện."); }
//     finally { finish(); }
//   }

//   function openDialog(type: Dialog["type"], conversation: Conversation) {
//     if (busy || !loggedIn || loadingList) return;
//     setMenuId(null); setRenameTitle(conversation.title); setDialogError(""); setDialog({ type, conversation });
//   }
//   function closeDialog() { if (!lock.current) { setDialog(null); setDialogError(""); } }
//   function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
//     if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(); }
//   }
//   const status = operation === "resume" ? "Đang xử lý xác nhận..." : operation === "send" ? "Đang xử lý yêu cầu..." : operation === "create" ? "Đang tạo hội thoại..." : operation === "rename" ? "Đang đổi tên..." : operation === "delete" ? "Đang xóa hội thoại..." : approvalStatus === "WAITING_CONFIRMATION" ? "Đang chờ bạn xác nhận" : approvalStatus === "INCOMPLETE" ? "Lượt xử lý chưa hoàn tất" : activeConversation?.title || "Trợ lý bán lẻ công nghệ";

//   return (
//     <section id={id} aria-label="Trợ lý Multi-Agent" className="relative flex h-[min(720px,calc(100dvh-112px))] w-[min(940px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-800 shadow-2xl shadow-slate-900/20">
//       {/* SIDEBAR */}
//       {sidebarOpen && <>
//         <button type="button" aria-label="Đóng lịch sử" onClick={() => setSidebarOpen(false)} className="absolute inset-0 z-20 bg-slate-900/30 sm:hidden" />
//         <aside className="absolute inset-y-0 left-0 z-30 flex w-[248px] max-w-[85%] shrink-0 flex-col border-r border-slate-200 bg-slate-50 sm:static sm:z-auto">
//           <div className="flex items-center justify-between px-4 pb-3 pt-4">
//             <div><p className="text-xs font-medium uppercase tracking-wider text-slate-400">Không gian trò chuyện</p><h3 className="mt-1 text-sm font-semibold">Lịch sử hội thoại</h3></div>
//             <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Ẩn lịch sử" className={iconButton}><PanelLeftClose size={18} /></button>
//           </div>
//           <div className="px-3 pb-4"><button type="button" disabled={!loggedIn || busy || loadingList || !historyReady || !!dialog} onClick={() => void createConversation()} className={`${primaryButton} w-full`}>
//             {operation === "create" ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={18} />} Cuộc trò chuyện mới
//           </button></div>
//           <div className="flex items-center justify-between px-4 pb-2"><span className="text-xs font-medium text-slate-500">Gần đây</span><button type="button" title="Tải lại danh sách" aria-label="Tải lại danh sách" disabled={!loggedIn || busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 disabled:opacity-40"><RefreshCw size={14} className={loadingList ? "animate-spin" : ""} /></button></div>
//           <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
//             {!loggedIn && <p className="px-2 py-3 text-xs leading-5 text-slate-500">Đăng nhập để xem lịch sử trò chuyện.</p>}
//             {loadingList && <p className="flex items-center gap-2 px-2 py-3 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" /> Đang tải hội thoại...</p>}
//             {listError && <p role="alert" className="rounded-xl bg-red-50 p-2.5 text-xs leading-5 text-red-700">{listError}</p>}
//             {loggedIn && !loadingList && !listError && !conversations.length && <p className="px-2 py-3 text-xs leading-5 text-slate-400">Chưa có cuộc trò chuyện nào.</p>}
//             {conversations.map((item) => {
//               const selected = activeId === item.conversation_id;
//               return <div key={item.conversation_id} className={`relative flex flex-wrap items-center gap-1 rounded-xl border ${selected ? "border-teal-100 bg-teal-50 text-teal-800" : "border-transparent text-slate-600 hover:bg-slate-100"}`}>
//                 <button type="button" disabled={busy || loadingList || !!dialog} aria-pressed={selected} onClick={() => selectConversation(item.conversation_id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-3 text-left disabled:cursor-not-allowed"><MessageSquare size={16} className="shrink-0" /><span className="truncate text-xs font-medium" title={item.title}>{item.title}</span></button>
//                 <button type="button" aria-label="Tùy chọn hội thoại" aria-expanded={menuId === item.conversation_id} disabled={busy || loadingList || !!dialog} onClick={(event) => { event.stopPropagation(); setMenuId((current) => current === item.conversation_id ? null : item.conversation_id); }} className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-40"><MoreHorizontal size={17} /></button>
//                 {menuId === item.conversation_id && <div onClick={(e) => e.stopPropagation()} className="mx-1 mb-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
//                   <button type="button" onClick={() => openDialog("rename", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-slate-50"><Pencil size={14} /> Đổi tên</button>
//                   <button type="button" onClick={() => openDialog("delete", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs text-red-600 hover:bg-red-50"><Trash2 size={14} /> Xóa hội thoại</button>
//                 </div>}
//               </div>;
//             })}
//           </div>
//           <div className="border-t border-slate-200 p-4"><div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={19} /></div><div><p className="text-xs font-semibold">Multi-Agent Assistant</p><p className="mt-0.5 text-[11px] text-slate-400">Hệ thống điều phối AI</p></div></div></div>
//         </aside>
//       </>}
//       {/* MAIN CHAT */}
//       <div className="flex min-w-0 flex-1 flex-col">
//         <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-3 py-3 sm:px-5">
//           {!sidebarOpen && <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Mở lịch sử" className={iconButton}><PanelLeftOpen size={19} /></button>}
//           <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-teal-700 text-white"><Bot size={23} /></div>
//           <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">AI Multi-Agent</h2><p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">{busy && <LoaderCircle size={12} className="shrink-0 animate-spin" />}{status}</p></div>
//           <button type="button" onClick={() => void createConversation()} disabled={!loggedIn || busy || loadingList || !historyReady || !!dialog} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className={iconButton}><Plus size={19} /></button>
//           <button type="button" onClick={onClose} aria-label="Thu nhỏ" className={iconButton}><Minus size={19} /></button>
//           <button type="button" onClick={onClose} aria-label="Đóng chatbot" className={iconButton}><X size={20} /></button>
//         </header>
//         <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-slate-50/70 to-white px-3 py-5 sm:px-6" aria-live="polite">
//           {!loggedIn ? <div className="flex h-full flex-col items-center justify-center text-center"><div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500"><LogIn size={25} /></div><h3 className="font-semibold">{authExpired ? "Vui lòng đăng nhập lại" : "Chào mừng bạn"}</h3><p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">Đăng nhập tài khoản khách hàng để sử dụng trợ lý AI và lưu lịch sử hội thoại.</p></div>
//             : loadingList || (activeId && (loadingMessages || (!historyError && loadedId !== activeId))) ? <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={19} className="animate-spin text-teal-700" /> Đang tải cuộc trò chuyện...</div>
//             : <>
//               {!visibleMessages.length && !pendingMessage && !historyError && <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
//                 <div className="mb-5 grid h-16 w-16 place-items-center rounded-[22px] bg-teal-50 text-teal-700 ring-1 ring-teal-100"><Sparkles size={30} /></div>
//                 <h3 className="text-xl font-bold tracking-tight text-slate-900">Xin chào! Tôi có thể giúp gì?</h3>
//                 <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Trò chuyện với trợ lý AI của hệ thống bán lẻ công nghệ. Các tính năng sẽ được mở rộng theo từng Agent.</p>
//                 <div className="mt-5 grid w-full max-w-md gap-2 sm:grid-cols-2">{["Bạn có thể làm gì?", "Xin chào, hãy giới thiệu về bạn"].map((prompt) => <button key={prompt} type="button" disabled={!canSend} onClick={() => { setInput(prompt); inputRef.current?.focus(); }} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-xs font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 disabled:opacity-40">{prompt}<ArrowUpRight size={15} className="shrink-0" /></button>)}</div>
//               </div>}
//               <div className="space-y-5">
//                 {visibleMessages.map((message, index) => {
//                   // Thẻ HITL đang chờ xác nhận đã hiển thị toàn bộ thông tin cần thiết.
//                   if (index === visibleMessages.length - 1 && (
//                     (hasOrderApproval && isRawOrderConfirmation(message)) || matchesCancelApproval(message, approvals) || matchesCartApproval(message, approvals)
//                   )) return null;
//                   return <MessageBubble key={message.id} message={message} />;
//                 })}
//                 {pendingMessage && <MessageBubble message={{ id: "pending", role: "user", content: pendingMessage, created_at: "" }} />}
//                 {(operation === "send" || operation === "resume") && pendingMessage && <div className="flex items-start gap-2.5"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={18} /></div><div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-100 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm"><LoaderCircle size={16} className="animate-spin text-teal-700" /> AI đang xử lý...</div></div>}
//                 {activeId && loadedId === activeId && approvals.length > 0 && (
//                   <div className={`ml-0 space-y-3 rounded-2xl border bg-white p-4 shadow-sm sm:ml-10 ${singleDestructiveApproval ? "border-red-200" : "border-teal-200"}`}>
//                     <div className="flex items-center gap-2.5">
//                       <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${singleDestructiveApproval ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-700"}`}><ApprovalIcon size={20} /></div>
//                       <div className="min-w-0">
//                         <h3 className="text-sm font-semibold text-slate-900">{singleOrderApproval ? "Xác nhận đặt hàng" : singleCancelApproval ? "Xác nhận hủy đơn hàng" : singleCartAction ? `Xác nhận ${cartApprovalUI[singleCartAction].title.toLocaleLowerCase("vi-VN")}` : "Xác nhận thao tác"}</h3>
//                         <p className="mt-0.5 text-xs text-slate-500">Vui lòng kiểm tra thông tin trước khi xác nhận.</p>
//                       </div>
//                     </div>
//                     {approvals.map((approval) => (
//                       <div key={approval.interrupt_id} className={singleSpecialApproval ? "space-y-3" : "space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4"}>
//                         {approval.action === "create_order" ? <>
//                           {!singleOrderApproval && <p className="text-sm font-semibold text-slate-800">Xác nhận đặt hàng</p>}
//                           <OrderConfirmation data={approval.data} />
//                         </> : approval.action === "cancel_order" ? <>
//                           {!singleCancelApproval && <p className="text-sm font-semibold text-slate-800">Xác nhận hủy đơn hàng</p>}
//                           <CancelOrderConfirmation data={approval.data} />
//                         </> : isCartApprovalAction(approval.action) ? <>
//                           <CartConfirmation action={approval.action} data={approval.data} />
//                         </> : <>
//                           <p className="break-words text-sm font-semibold text-slate-800">{approval.message}</p>
//                           <dl className="divide-y divide-slate-200/70 rounded-xl bg-slate-50 px-3">
//                             {Object.entries(approval.data).map(([key, value]) => (
//                               <div key={key} className="grid gap-1 py-2.5 text-xs sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
//                                 <dt className="font-medium text-slate-500">{approvalFieldLabels[key] ?? key}</dt>
//                                 <dd className="min-w-0 whitespace-pre-wrap break-words font-semibold leading-5 text-slate-800 [overflow-wrap:anywhere]">{formatApprovalValue(key, value)}</dd>
//                               </div>
//                             ))}
//                           </dl>
//                         </>}
//                         <div className="flex flex-wrap justify-end gap-2">
//                           {[false, true].map((approved) => (
//                             <button key={String(approved)} type="button" disabled={!canResolve}
//                               aria-pressed={approvals.length > 1 ? decisions[approval.interrupt_id] === approved : undefined}
//                               onClick={() => {
//                                 if (approvals.length === 1) void resolveApprovals({ [approval.interrupt_id]: approved });
//                                 else setDecisions((prev) => ({ ...prev, [approval.interrupt_id]: approved }));
//                               }}
//                               className={`${approved ? (isDestructiveApproval(approval.action) ? "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40" : primaryButton) : "inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"} ${approvals.length > 1 && decisions[approval.interrupt_id] === approved ? (isDestructiveApproval(approval.action) && approved ? "ring-2 ring-red-500 ring-offset-2" : "ring-2 ring-teal-500 ring-offset-2") : ""}`}>
//                               {approved ? (approval.action === "cancel_order" ? <X size={16} /> : isDestructiveApproval(approval.action) ? <Trash2 size={16} /> : <Check size={16} />) : (isDestructiveApproval(approval.action) ? <ShieldCheck size={16} /> : <X size={16} />)}
//                               {approvalButtonLabel(approval.action, approved)}
//                             </button>
//                           ))}
//                         </div>
//                       </div>
//                     ))}
//                     {approvals.length > 1 && <button type="button" className={`${primaryButton} w-full`} disabled={!canResolve || approvals.some((a) => typeof decisions[a.interrupt_id] !== "boolean")} onClick={() => void resolveApprovals(decisions)}>Gửi các quyết định</button>}
//                     {operation === "resume" && <p className="flex items-center gap-2 text-xs text-teal-700"><LoaderCircle size={15} className="animate-spin" /> Đang xử lý quyết định...</p>}
//                   </div>
//                 )}
//                 {activeId && loadedId === activeId && approvalStatus === "INCOMPLETE" && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Lượt xử lý trước chưa hoàn tất. Hãy kiểm tra lại trạng thái trước khi tiếp tục. Không tự gửi lại yêu cầu. <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="font-semibold underline disabled:opacity-40">Kiểm tra lại</button></div>}
//               </div>
//             </>}
//         </div>
//         {/* COMPOSER */}
//         <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="shrink-0 border-t border-slate-100 bg-white p-3 sm:px-5 sm:pb-4">
//           {messageError && <div role="alert" className="mb-2 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"><AlertTriangle size={15} className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1 break-words">{messageError}{activeId && <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="ml-2 font-semibold underline underline-offset-2 disabled:opacity-40">Kiểm tra lịch sử</button>}</div></div>}
//           {listError && !sidebarOpen && <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{listError} <button type="button" disabled={busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="font-semibold underline">Tải lại</button></p>}
//           {voiceError && <div role="alert" className="mb-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
//             <AlertTriangle size={15} className="mt-0.5 shrink-0" />
//             <span className="flex-1">{voiceError}</span>
//             <button type="button" onClick={() => setVoiceError("")} aria-label="Đóng thông báo giọng nói"><X size={15} /></button>
//           </div>}
//           {listening && <div role="status" className="mb-2 flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-800">
//             <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" />
//             <span className="min-w-0 break-words">{stoppingMic ? "Đang hoàn tất nhận diện..." : interimTranscript || "Đang nghe... Hãy nói bằng tiếng Việt."}</span>
//           </div>}
//           <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-100">
//             <textarea ref={inputRef} aria-label="Nội dung tin nhắn" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={!loggedIn ? "Đăng nhập để trò chuyện..." : approvalStatus === "WAITING_CONFIRMATION" ? "Vui lòng xác nhận hoặc hủy thao tác..." : approvalStatus === "INCOMPLETE" ? "Lượt xử lý trước chưa hoàn tất..." : "Nhập câu hỏi của bạn..."} disabled={!canSend} rows={2} className="max-h-32 min-h-11 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm leading-5 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed" />
//             <button type="button" onClick={toggleMicrophone} disabled={!canSend || !recognitionSupported || stoppingMic}
//               aria-label={listening ? "Dừng nhận diện giọng nói" : "Nhập bằng giọng nói"} aria-pressed={listening}
//               title={!recognitionSupported ? "Trình duyệt không hỗ trợ nhập giọng nói" : listening ? "Dừng ghi âm" : "Nhập bằng giọng nói (tiếng Việt)"}
//               className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40 ${listening ? "bg-red-100 text-red-600 ring-1 ring-red-200 hover:bg-red-200" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-teal-50 hover:text-teal-700"}`}>
//               {stoppingMic ? <LoaderCircle size={18} className="animate-spin" /> : listening ? <MicOff size={19} /> : <Mic size={19} />}
//             </button>
//             <button type="submit" aria-label="Gửi tin nhắn" disabled={!canSend || listening || !input.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-700 text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40">{operation === "send" ? <LoaderCircle size={19} className="animate-spin" /> : <Send size={18} />}</button>
//           </div>
//           <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">Enter để gửi · Shift + Enter để xuống dòng · AI có thể đưa ra thông tin chưa chính xác.</p>
//           {recognitionSupported && <p className="mt-1 text-center text-[10px] leading-4 text-slate-400">Microphone nhập văn bản, không tự gửi. Dịch vụ giọng nói có thể xử lý âm thanh qua máy chủ bên ngoài.</p>}
//         </form>
//       </div>
//       {/* RENAME / DELETE DIALOG */}
//       {dialog && <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDialog(); }}>
//         <div role="dialog" aria-modal="true" aria-labelledby={dialogTitleId} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
//           <div className="mb-4 flex items-start gap-3"><div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${dialog.type === "delete" ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-700"}`}>{dialog.type === "delete" ? <AlertTriangle size={21} /> : <Pencil size={20} />}</div><div className="min-w-0 flex-1"><h3 id={dialogTitleId} className="text-base font-bold">{dialog.type === "delete" ? "Xóa cuộc trò chuyện?" : "Đổi tên cuộc trò chuyện"}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{dialog.type === "delete" ? "Lịch sử tin nhắn và checkpoint liên quan sẽ bị xóa." : "Đặt tên để dễ tìm lại hội thoại."}</p></div><button type="button" disabled={busy} onClick={closeDialog} aria-label="Đóng hộp thoại" className={iconButton}><X size={18} /></button></div>
//           {dialog.type === "rename" ? <form onSubmit={confirmRename}>
//             <label htmlFor={renameInputId} className="mb-2 block text-xs font-semibold text-slate-600">Tên mới</label><input id={renameInputId} autoFocus maxLength={100} disabled={busy} value={renameTitle} onChange={(e) => { setRenameTitle(e.target.value); setDialogError(""); }} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" /><p className="mt-1 text-right text-xs text-slate-400">{renameTitle.length}/100</p>
//             {dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
//             <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="submit" disabled={busy || !renameTitle.trim() || renameTitle.trim() === dialog.conversation.title} className={primaryButton}>{operation === "rename" && <LoaderCircle size={16} className="animate-spin" />} Lưu thay đổi</button></div>
//           </form> : <>
//             <p className="break-words rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">{dialog.conversation.title}</p>{dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
//             <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="button" disabled={busy} onClick={() => void confirmDelete()} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">{operation === "delete" && <LoaderCircle size={16} className="animate-spin" />} Xóa hội thoại</button></div>
//           </>}
//         </div>
//       </div>}
//     </section>
//   );
// }

// // ==================== MESSAGE BUBBLE ====================

// function MessageBubble({ message }: { message: ConversationMessage }) {
//   const user = message.role === "user";
//   const rawCancel = parseRawCancelConfirmation(message);
//   const rawCart = parseRawCartConfirmation(message);
//   return <div className={`flex items-start gap-2.5 ${user ? "justify-end" : "justify-start"}`}>
//     {!user && <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={18} /></div>}
//     <div className={`min-w-0 max-w-[88%] ${user ? "text-right" : "text-left"}`}>
//       {!user && <p className="mb-1 text-[11px] font-semibold text-slate-500">AI Assistant</p>}
//       <div className={`min-w-0 break-words rounded-2xl px-3.5 py-2.5 text-left text-sm leading-6 [overflow-wrap:anywhere] ${user ? "whitespace-pre-wrap rounded-tr-sm bg-teal-700 text-white" : "rounded-tl-sm border border-slate-100 bg-white text-slate-700 shadow-sm"}`}>
//         {user ? message.content : rawCart ? <div className="space-y-2">
//           <p className="font-semibold text-slate-900">Yêu cầu {cartApprovalUI[rawCart.action].title.toLocaleLowerCase("vi-VN")}</p>
//           <CartConfirmation action={rawCart.action} data={rawCart.data} historical />
//         </div> : rawCancel ? <div className="space-y-2">
//           <p className="font-semibold text-slate-900">Yêu cầu hủy đơn hàng</p>
//           <dl className="space-y-1.5"><OrderInfoRow label="Mã đơn hàng" value={rawCancel.order_code} /><OrderInfoRow label="Tổng giá trị" value={orderMoney(rawCancel.order_total_amount)} /></dl>
//         </div> : <MarkdownMessage content={isRawOrderConfirmation(message)
//           ? "Thông tin đơn hàng đã được gửi để bạn kiểm tra và xác nhận."
//           : message.content} />}
//       </div>
//       {message.created_at && <p className="mt-1 px-1 text-[10px] text-slate-400">{timeLabel(message.created_at)}</p>}
//     </div>
//   </div>;
// }

"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import axios from "axios";
import {
  Bot, X, Send, MessageCircle, Minus, Plus, MessageSquare,
  Trash2, PanelLeftClose, PanelLeftOpen, LoaderCircle,
  MoreHorizontal, Pencil, AlertTriangle, Sparkles, RefreshCw,
  ArrowUpRight, LogIn, ShieldCheck, Check, Mic, MicOff,
  ShoppingBag, ShoppingCart, Package, MapPin, Wallet, Truck, Store,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Element, ElementContent, Root } from "hast";
import {
  aiServiceMultiAgent,
  StreamRequestError,
  type Conversation,
  type ConversationMessage,
  type Approval,
  type ApprovalStatus,
} from "@/lib/axios/services/customer-services/ai_service_multi_agent";

// ==================== MARKDOWN ====================

function rehypeTableLineBreaks() {
  return (tree: Root) => {
    function visit(element: Element, inTableCell = false) {
      if (element.tagName === "code" || element.tagName === "pre") return;
      const isCell = inTableCell || element.tagName === "td" || element.tagName === "th";
      element.children = element.children.flatMap((child): ElementContent[] => {
        if (child.type === "element") {
          visit(child, isCell);
          return [child];
        }
        const br = (): Element => ({ type: "element", tagName: "br", properties: {}, children: [] });
        if (isCell && child.type === "raw" && /^<br[ \t]*\/?[ \t]*>$/i.test(child.value)) return [br()];
        if (isCell && child.type === "text") {
          return child.value.split(/<br[ \t]*\/?[ \t]*>/gi).flatMap((value, i): ElementContent[] => [
            ...(i ? [br()] : []),
            ...(value ? [{ type: "text" as const, value }] : []),
          ]);
        }
        return [child];
      });
    }
    for (const child of tree.children) if (child.type === "element") visit(child);
  };
}

function MarkdownMessage({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeTableLineBreaks]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
        h1: ({ children }) => <h1 className="mb-2 mt-3 text-lg font-bold first:mt-0">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-bold first:mt-0">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-bold first:mt-0">{children}</h3>,
        ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
        blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-teal-300 pl-3 text-slate-500">{children}</blockquote>,
        table: ({ children }) => (
          <div tabIndex={0} role="region" aria-label="Bảng dữ liệu trong câu trả lời" className="my-3 max-w-full overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-max min-w-full border-collapse text-left text-xs">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-teal-50 text-slate-800">{children}</thead>,
        th: ({ children }) => <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2 font-semibold">{children}</th>,
        td: ({ children }) => <td className="border-b border-slate-100 px-3 py-2 align-top"><div className="max-w-72 whitespace-normal break-words">{children}</div></td>,
        code: ({ children, className }) => <code className={className ? "text-xs text-inherit" : "rounded bg-slate-100 px-1 py-0.5 text-xs text-inherit"}>{children}</code>,
        pre: ({ children }) => <pre className="my-2 max-w-full overflow-x-auto rounded-lg bg-slate-900 p-3 text-slate-100 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
        a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-teal-700 underline underline-offset-2">{children}</a>,
        hr: () => <hr className="my-3 border-slate-200" />,
      }}
    >{content}</ReactMarkdown>
  );
}

// ==================== TYPES / HELPERS ====================

type Dialog = { type: "rename" | "delete"; conversation: Conversation };
type Operation = "send" | "resume" | "create" | "rename" | "delete";

const NEW_TITLE = "Cuộc trò chuyện mới";
const iconButton = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40";

// ==================== HITL DISPLAY ====================

const approvalActionLabels: Record<string, string> = {
  create_order: "đặt hàng",
  cancel_order: "hủy đơn hàng",
  add_cart_item: "thêm sản phẩm vào giỏ hàng",
  update_cart_quantity: "cập nhật số lượng sản phẩm",
  remove_cart_item: "xóa sản phẩm khỏi giỏ hàng",
  clear_cart: "xóa toàn bộ giỏ hàng",
  update_account_information: "cập nhật thông tin tài khoản",
  update_customer_information: "cập nhật thông tin khách hàng",
  create_customer_address: "thêm địa chỉ",
  update_customer_address: "chỉnh sửa địa chỉ",
  delete_customer_address: "xóa địa chỉ",
  set_default_customer_address: "thiết lập địa chỉ mặc định",
};

const approvalFieldLabels: Record<string, string> = {
  order_id: "ID đơn hàng",
  order_code: "Mã đơn hàng",
  order_total_amount: "Tổng giá trị đơn hàng",
  product_name: "Tên sản phẩm",
  sku: "Mã phiên bản (SKU)",
  quantity: "Số lượng",
  price: "Đơn giá",
  total_price: "Thành tiền",
  user_name: "Tên tài khoản mới",
  user_phone: "Số điện thoại mới",
  customer_full_name: "Họ và tên",
  customer_date_of_birth: "Ngày sinh",
  customer_gender: "Giới tính",
  address_id: "Mã địa chỉ",
  customer_address_id: "Mã địa chỉ",
  current_address: "Địa chỉ hiện tại",
  customer_address_line: "Địa chỉ chi tiết",
  customer_address_ward: "Phường/xã",
  customer_address_province: "Tỉnh/thành phố",
  customer_address_default: "Địa chỉ mặc định",
};

function formatApprovalValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return "Chưa có thông tin";
  if (["order_total_amount", "price", "total_price"].includes(key)) return orderMoney(value);

  if (key === "customer_gender" && typeof value === "string") {
    const genders: Record<string, string> = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };
    return genders[value] ?? value;
  }

  if (key === "customer_date_of_birth" && typeof value === "string") {
    const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (date) return `${date[3]}/${date[2]}/${date[1]}`;
  }

  if (typeof value === "boolean") return value ? "Có" : "Không";

  if (key === "current_address" && typeof value === "object" && !Array.isArray(value)) {
    const address = value as Record<string, unknown>;
    const parts = [address.customer_address_line, address.customer_address_ward, address.customer_address_province]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    if (parts.length) {
      const defaultStatus = typeof address.customer_address_default === "boolean"
        ? `\nĐịa chỉ mặc định: ${address.customer_address_default ? "Có" : "Không"}` : "";
      return parts.join(", ") + defaultStatus;
    }
  }

  if (Array.isArray(value)) return value.map((item) => formatApprovalValue(key, item)).join("\n") || "Không có";
  if (typeof value === "object") {
    return Object.entries(value).map(([field, item]) =>
      `${approvalFieldLabels[field] ?? field}: ${formatApprovalValue(field, item)}`
    ).join("\n") || "Không có thông tin";
  }

  return String(value);
}

// ==================== ORDER CONFIRMATION ====================

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", maximumFractionDigits: 2,
});

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function orderText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function orderNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function orderMoney(value: unknown): string {
  const amount = orderNumber(value);
  return amount === null ? "Chưa có thông tin" : vndFormatter.format(amount);
}

// Chỉ nhận diện tin nhắn HITL đặt hàng dạng thô của API hiện tại.
// Không ẩn phản hồi tư vấn, thông báo lỗi hoặc kết quả đặt hàng thành công.
function isRawOrderConfirmation(message: ConversationMessage): boolean {
  if (message.role !== "assistant") return false;
  const lines = message.content.trim().split(/\r?\n/);
  const heading = (lines[0] ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
  if (heading !== "Bạn có xác nhận đặt đơn hàng này không?") return false;
  const raw = lines.slice(1).join("\n");
  return ["fulfillmentType", "items", "paymentMethod", "totalAmount"].every((key) =>
    new RegExp(`^\\s*[-*]\\s+\\*{0,2}${key}\\*{0,2}\\s*:`, "m").test(raw)
  );
}

// Nhận diện đúng payload hủy đơn dạng Markdown thô, không ẩn các phản hồi tra cứu khác.
function parseRawCancelConfirmation(message: ConversationMessage): Record<string, string> | null {
  if (message.role !== "assistant") return null;
  const lines = message.content.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const heading = (lines[0] ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
  if (/^(?:Bạn có xác nhận hủy đơn hàng(?:\s+[^?]+)? không\?|Xác nhận hủy đơn hàng)$/i.test(heading)) lines.shift();
  const result: Record<string, string> = {};
  for (const line of lines) {
    const match = /^[-*]\s+(order_id|order_code|order_total_amount)\s*:\s*(.+)$/.exec(line.replace(/\*\*/g, ""));
    if (!match || Object.prototype.hasOwnProperty.call(result, match[1])) return null;
    result[match[1]] = match[2].trim().replace(/^`|`$/g, "");
  }
  if (Object.keys(result).length !== 3 || !/^\d+$/.test(result.order_id ?? "") || !result.order_code || orderNumber(result.order_total_amount) === null) return null;
  return result;
}

function matchesCancelApproval(message: ConversationMessage, approvals: Approval[]): boolean {
  const raw = parseRawCancelConfirmation(message);
  if (!raw) return false;
  return approvals.some((approval) => {
    if (approval.action !== "cancel_order") return false;
    const data = asRecord(approval.data);
    return orderText(data.order_id) === raw.order_id && orderText(data.order_code) === raw.order_code
      && orderNumber(data.order_total_amount) === orderNumber(raw.order_total_amount);
  });
}

function CancelOrderConfirmation({ data }: { data: unknown }) {
  const order = asRecord(data);
  const code = orderText(order.order_code);
  return <div className="space-y-3">
    <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50/70 p-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-red-600 ring-1 ring-red-100"><AlertTriangle size={20} /></div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900">Bạn có muốn hủy đơn hàng này?</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Kiểm tra mã đơn hàng và tổng giá trị trước khi xác nhận. Chọn giữ đơn hàng nếu bạn không muốn hủy.</p>
      </div>
    </div>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800"><ShoppingBag size={16} className="text-slate-500" /> Thông tin đơn hàng</div>
      <dl className="space-y-3 p-3">
        <OrderInfoRow label="Mã đơn hàng" value={code} />
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
          <dt className="text-xs font-medium text-slate-600">Tổng giá trị đơn hàng</dt>
          <dd className="text-lg font-bold tracking-tight text-slate-900 tabular-nums">{orderMoney(order.order_total_amount)}</dd>
        </div>
      </dl>
    </div>
  </div>;
}

function OrderInfoRow({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-xs">
    <dt className="text-slate-500">{label}</dt>
    <dd className="min-w-0 break-words text-right font-medium text-slate-800 [overflow-wrap:anywhere]">{value || "Chưa có thông tin"}</dd>
  </div>;
}

function OrderPriceRow({ label, value, discount = false }: { label: string; value: unknown; discount?: boolean }) {
  const amount = orderNumber(value);
  return <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs sm:text-sm">
    <dt className="text-slate-600">{label}</dt>
    <dd className={`font-medium tabular-nums ${discount && amount !== null && amount > 0 ? "text-emerald-700" : "text-slate-800"}`}>
      {discount && amount !== null && amount > 0 ? "−" : ""}{orderMoney(value)}
    </dd>
  </div>;
}

function OrderConfirmation({ data }: { data: unknown }) {
  const order = asRecord(data);
  const items = Array.isArray(order.items) ? order.items.map(asRecord) : [];
  const calculated = Array.isArray(order.calculatedProducts) ? order.calculatedProducts.map(asRecord) : [];
  const pickup = order.fulfillmentType === "STORE_PICKUP";
  const delivery = order.fulfillmentType === "HOME_DELIVERY";
  const fulfillment = pickup ? "Nhận tại cửa hàng" : delivery ? "Giao hàng tận nơi" : "Chưa xác định hình thức nhận hàng";
  const address = [order.addressLine, order.ward, order.province].map(orderText).filter(Boolean).join(", ");
  const branch = orderText(order.branchId);
  const paymentLabels: Record<string, string> = {
    COD: "Thanh toán khi nhận hàng", MOMO: "Ví MoMo", VNPAY: "Thanh toán qua VNPAY",
  };
  const payment = paymentLabels[orderText(order.paymentMethod)] ?? "Chưa xác định phương thức thanh toán";
  const originalSubtotal = orderNumber(order.originalSubtotal);
  const subtotal = orderNumber(order.subtotal);
  const discountAmount = orderNumber(order.discountAmount);
  const couponDiscount = orderNumber(order.couponDiscountAmount);
  // subtotal đã trừ khuyến mãi trực tiếp; không trừ lại coupon hai lần.
  const directDiscount = originalSubtotal !== null && subtotal !== null && originalSubtotal >= subtotal
    ? originalSubtotal - subtotal
    : discountAmount !== null && couponDiscount !== null && discountAmount >= couponDiscount
      ? discountAmount - couponDiscount : null;
  const total = orderNumber(order.totalAmount) ?? orderNumber(order.expectedTotalAmount);
  const coupon = orderText(order.couponId);
  const FulfillmentIcon = pickup ? Store : Truck;
  const incomplete = !items.length || total === null || (!pickup && !delivery) || !address
    || !orderText(order.recipientName) || !orderText(order.recipientPhone)
    || !paymentLabels[orderText(order.paymentMethod)] || (pickup && !branch);

  return <div className="space-y-3">
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2.5">
        <h4 className="flex items-center gap-2 text-xs font-semibold text-slate-800"><ShoppingBag size={16} className="text-teal-700" /> Sản phẩm đặt mua</h4>
        <span className="text-xs text-slate-500">{items.length} dòng sản phẩm</span>
      </div>
      {items.length ? <div className="divide-y divide-slate-100">
        {items.map((item, index) => {
          const sku = orderText(item.sku);
          const quote = sku ? calculated.find((entry) => orderText(entry.sku) === sku) : undefined;
          const unitPrice = orderNumber(quote?.price);
          const quantity = orderNumber(item.quantity);
          const options = [item.storage, item.ram, item.ssd, item.color].map(orderText).filter(Boolean).join(" · ");
          return <div key={`${sku}-${index}`} className="flex min-w-0 items-start gap-3 p-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700"><Package size={21} /></div>
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold leading-5 text-slate-900">{orderText(item.productName) || "Sản phẩm chưa xác định"}</p>
              {options && <p className="mt-1 break-words text-xs text-slate-600">{options}</p>}
              {/* API hiện tại chỉ có SKU, chưa trả riêng tên phiên bản. */}
              {sku && <p className="mt-1 break-all text-[10px] leading-4 text-slate-500">Mã phiên bản: {sku}</p>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">Số lượng: {quantity !== null && quantity > 0 ? quantity : "Chưa xác định"}</span>
                <span className="text-xs font-semibold tabular-nums text-slate-800">{unitPrice === null ? "Chưa có giá gốc" : `${orderMoney(unitPrice)}/chiếc`}</span>
              </div>
              {orderText(quote?.promotionName) && <p className="mt-1.5 break-words text-[11px] leading-4 text-emerald-700">{orderText(quote?.promotionName)}</p>}
            </div>
          </div>;
        })}
      </div> : <p className="p-3 text-xs text-slate-500">Chưa có thông tin sản phẩm.</p>}
    </div>

    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
      <h4 className="flex items-center gap-2 text-xs font-semibold text-slate-800"><MapPin size={16} className="text-teal-700" /> Thông tin nhận hàng</h4>
      <dl className="space-y-2">
        <OrderInfoRow label="Người nhận" value={orderText(order.recipientName)} />
        <OrderInfoRow label="Số điện thoại" value={orderText(order.recipientPhone)} />
      </dl>
      <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-2.5">
        <FulfillmentIcon size={18} className="mt-0.5 shrink-0 text-teal-700" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-800">{fulfillment}</p>
          {pickup && <p className="mt-1 text-xs font-medium text-slate-700">{branch ? `Chi nhánh ${branch}` : "Chưa xác định chi nhánh"}</p>}
          <p className="mt-1 break-words text-xs leading-5 text-slate-600">{address || "Chưa có địa chỉ"}</p>
        </div>
      </div>
      <div className="flex items-center gap-2.5 border-t border-slate-100 pt-3 text-xs">
        <Wallet size={17} className="shrink-0 text-teal-700" />
        <div><p className="text-slate-500">Phương thức thanh toán</p><p className="mt-0.5 font-semibold text-slate-800">{payment}</p></div>
      </div>
    </div>

    <div className="space-y-3 rounded-xl border border-teal-100 bg-teal-50/40 p-3 sm:p-4">
      <h4 className="text-xs font-semibold text-slate-800">Chi tiết thanh toán</h4>
      <dl className="space-y-2">
        <OrderPriceRow label="Tạm tính theo giá gốc" value={originalSubtotal} />
        <OrderPriceRow label="Khuyến mãi trực tiếp" value={directDiscount} discount />
        <OrderPriceRow label={coupon ? `Coupon (mã ${coupon})` : "Giảm giá coupon"} value={couponDiscount} discount />
        <OrderPriceRow label="Phí vận chuyển" value={order.shippingFee} />
      </dl>
      <div className="border-t border-teal-200/80 pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800">Tổng thanh toán</span>
          <span className="text-xl font-bold tracking-tight text-teal-800 tabular-nums">{orderMoney(total)}</span>
        </div>
        {discountAmount !== null && discountAmount > 0 && <p className="mt-1 text-right text-xs font-medium text-emerald-700">Tiết kiệm {orderMoney(discountAmount)}</p>}
      </div>
    </div>
    {incomplete && <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> Thông tin đơn hàng chưa đầy đủ. Hãy kiểm tra trước khi xác nhận.</p>}
  </div>;
}


// ==================== CART CONFIRMATION ====================

const cartApprovalUI = {
  add_cart_item: {
    title: "Thêm vào giỏ hàng",
    confirm: "Thêm vào giỏ",
    description: "Kiểm tra phiên bản, số lượng và đơn giá trước khi thêm.",
    question: "Bạn có xác nhận thêm sản phẩm vào giỏ hàng không?",
    fields: ["product_name", "sku", "quantity", "price", "total_price"],
    icon: ShoppingCart,
    destructive: false,
  },
  update_cart_quantity: {
    title: "Cập nhật số lượng",
    confirm: "Lưu số lượng",
    description: "Số lượng bên dưới là số lượng mới của sản phẩm trong giỏ hàng.",
    question: "Bạn có xác nhận cập nhật số lượng sản phẩm không?",
    fields: ["sku", "quantity"],
    icon: Pencil,
    destructive: false,
  },
  remove_cart_item: {
    title: "Xóa sản phẩm",
    confirm: "Xóa sản phẩm",
    description: "Toàn bộ số lượng của phiên bản này sẽ được xóa khỏi giỏ hàng.",
    question: "Bạn có xác nhận xóa sản phẩm khỏi giỏ hàng không?",
    fields: ["sku"],
    icon: Trash2,
    destructive: true,
  },
  clear_cart: {
    title: "Xóa toàn bộ giỏ hàng",
    confirm: "Xóa giỏ hàng",
    description: "Tất cả sản phẩm trong giỏ hàng sẽ bị xóa. Thao tác này không hủy các đơn hàng đã đặt.",
    question: "Bạn có xác nhận xóa toàn bộ sản phẩm trong giỏ hàng không?",
    fields: [],
    icon: Trash2,
    destructive: true,
  },
} as const;

type CartApprovalAction = keyof typeof cartApprovalUI;

function isCartApprovalAction(action: string): action is CartApprovalAction {
  return Object.prototype.hasOwnProperty.call(cartApprovalUI, action);
}

function isDestructiveApproval(action: string): boolean {
  return action === "cancel_order" || (isCartApprovalAction(action) && cartApprovalUI[action].destructive);
}

function approvalButtonLabel(action: string, approved: boolean): string {
  if (action === "cancel_order") return approved ? "Xác nhận hủy đơn" : "Giữ đơn hàng";
  if (isCartApprovalAction(action)) {
    return approved ? cartApprovalUI[action].confirm : isDestructiveApproval(action) ? "Giữ nguyên" : "Hủy";
  }
  return approved ? (action === "create_order" ? "Xác nhận đặt hàng" : "Xác nhận") : "Hủy";
}

function cartQuantity(value: unknown): number | null {
  const quantity = orderNumber(value);
  return quantity !== null && Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
}

// Nhận diện nội dung HITL đã lưu trong lịch sử dựa trên đúng câu hỏi và trường dữ liệu.
// Không coi phản hồi tra cứu sản phẩm hoặc giỏ hàng thông thường là yêu cầu xác nhận.
function parseRawCartConfirmation(message: ConversationMessage): { action: CartApprovalAction; data: Record<string, string> } | null {
  if (message.role !== "assistant") return null;
  const lines = message.content.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const heading = (lines.shift() ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
  const action = (Object.keys(cartApprovalUI) as CartApprovalAction[]).find((key) => cartApprovalUI[key].question === heading);
  if (!action) return null;
  const fields: readonly string[] = cartApprovalUI[action].fields;
  const data: Record<string, string> = {};
  for (const line of lines) {
    const match = /^[-*]\s+([^:]+):\s*(.+)$/.exec(line.replace(/\*\*/g, ""));
    if (!match) return null;
    const label = match[1].trim().replace(/^`|`$/g, "");
    const key = fields.find((field) => field === label || approvalFieldLabels[field] === label);
    if (!key || Object.prototype.hasOwnProperty.call(data, key)) return null;
    const value = match[2].trim().replace(/^`|`$/g, "");
    if (!value) return null;
    data[key] = value;
  }
  if (fields.length !== Object.keys(data).length) return null;
  if (fields.includes("quantity") && cartQuantity(data.quantity) === null) return null;
  if (fields.includes("price") && (orderNumber(data.price) === null || orderNumber(data.total_price) === null)) return null;
  return { action, data };
}

function matchesCartApproval(message: ConversationMessage, approvals: Approval[]): boolean {
  const raw = parseRawCartConfirmation(message);
  if (!raw) return false;
  return approvals.some((approval) => {
    if (approval.action !== raw.action) return false;
    const data = asRecord(approval.data);
    if (Object.keys(data).length !== Object.keys(raw.data).length) return false;
    return Object.entries(raw.data).every(([key, value]) =>
      ["quantity", "price", "total_price"].includes(key)
        ? orderNumber(data[key]) === orderNumber(value)
        : orderText(data[key]) === value,
    );
  });
}

function CartConfirmation({ action, data, historical = false }: {
  action: CartApprovalAction;
  data: unknown;
  historical?: boolean;
}) {
  const config = cartApprovalUI[action];
  const cart = asRecord(data);
  const productName = orderText(cart.product_name);
  const sku = orderText(cart.sku);
  const quantity = cartQuantity(cart.quantity);
  const Icon = config.icon;
  const adding = action === "add_cart_item";
  const updating = action === "update_cart_quantity";
  const clearing = action === "clear_cart";
  const fields: readonly string[] = config.fields;
  const incomplete = (!clearing && !sku) || ((adding || updating) && quantity === null)
    || (adding && (!productName || orderNumber(cart.price) === null || orderNumber(cart.total_price) === null));
  const extraFields = Object.entries(cart).filter(([key]) => !fields.includes(key) && key !== "product_name");

  return <div className="space-y-3">
    {(!historical || clearing) && <div className={`flex items-start gap-3 rounded-xl border p-3 ${config.destructive ? "border-red-100 bg-red-50/60" : "border-teal-100 bg-teal-50/50"}`}>
      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white ${config.destructive ? "text-red-600 ring-1 ring-red-100" : "text-teal-700 ring-1 ring-teal-100"}`}><Icon size={20} /></div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900">{clearing ? "Toàn bộ sản phẩm trong giỏ hàng" : config.title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">{historical && clearing ? "Phạm vi yêu cầu: toàn bộ giỏ hàng." : config.description}</p>
      </div>
    </div>}
    {!clearing && <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex min-w-0 items-start gap-3 p-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Package size={21} /></div>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold leading-5 text-slate-900">{productName || "Sản phẩm trong giỏ hàng"}</p>
          <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">Mã phiên bản (SKU)</p>
          <p className="mt-0.5 break-all text-xs leading-5 text-slate-700">{sku || "Chưa có thông tin"}</p>
        </div>
      </div>
      {(adding || updating) && <div className="border-t border-slate-100 px-3 py-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">{adding ? "Số lượng thêm" : "Số lượng mới"}</span>
          <span className="rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-bold text-teal-800 tabular-nums">{quantity === null ? "Chưa xác định" : `${quantity} sản phẩm`}</span>
        </div>
        {adding && <dl className="mt-3"><OrderPriceRow label="Đơn giá" value={cart.price} /></dl>}
      </div>}
      {adding && <div className="border-t border-teal-100 bg-teal-50/50 px-3 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">Thành tiền sản phẩm thêm</span>
          <span className="text-lg font-bold tracking-tight text-teal-800 tabular-nums">{orderMoney(cart.total_price)}</span>
        </div>
        <p className="mt-1 text-[11px] leading-4 text-slate-500">Theo giá gốc, chưa áp dụng khuyến mãi hoặc coupon.</p>
      </div>}
    </div>}
    {extraFields.length > 0 && <dl className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      {extraFields.map(([key, value]) => <OrderInfoRow key={key} label={approvalFieldLabels[key] ?? key} value={formatApprovalValue(key, value)} />)}
    </dl>}
    {incomplete && <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> Thông tin sản phẩm chưa đầy đủ. Hãy kiểm tra lại.</p>}
  </div>;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof StreamRequestError && error.status === 401) {
    return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
    const data = error.response?.data;
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.message === "string") return data.message;
    if (status === 403) return "Bạn không có quyền sử dụng Multi-Agent.";
    if (status === 409) return "Cuộc trò chuyện đang được xử lý hoặc lượt trước chưa hoàn tất.";
    if (status === 422) return "Thông tin gửi lên chưa hợp lệ.";
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "Yêu cầu quá thời gian chờ. Hãy kiểm tra lịch sử trước khi gửi lại.";
    if (!error.response) return "Không thể kết nối đến Multi-Agent Service.";
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function isUnauthorized(error: unknown) {
  return (axios.isAxiosError(error) && error.response?.status === 401)
    || (error instanceof StreamRequestError && error.status === 401);
}

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// SessionStorage chỉ dùng để nhận diện trạng thái đăng nhập trên giao diện.
// Backend xác thực và lấy user_id từ JWT; không gửi userId vào các API.
function readSessionUser() {
  return typeof window === "undefined" ? "" : (sessionStorage.getItem("userId") ?? "").trim();
}

// ==================== WEB SPEECH API ====================

// Khai báo kiểu cục bộ vì SpeechRecognition chưa có trong mọi phiên bản lib.dom.
type BrowserSpeechResult = { readonly isFinal: boolean; readonly 0: { transcript: string } };
type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { resultIndex: number; results: ArrayLike<BrowserSpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => BrowserRecognition;
  webkitSpeechRecognition?: new () => BrowserRecognition;
};

function getRecognitionConstructor() {
  if (typeof window === "undefined") return undefined;
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function speechError(code: string) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed": return "Không được cấp quyền microphone hoặc dịch vụ nhận diện không khả dụng.";
    case "audio-capture": return "Không tìm thấy microphone. Vui lòng kiểm tra thiết bị.";
    case "no-speech": return "Chưa nhận diện được giọng nói. Vui lòng thử lại.";
    case "network": return "Không thể kết nối dịch vụ nhận diện giọng nói.";
    case "language-not-supported": return "Trình duyệt chưa hỗ trợ nhận diện tiếng Việt.";
    default: return "Không thể nhận diện giọng nói. Vui lòng thử lại.";
  }
}

// ==================== FLOATING CHATBOT ====================

export default function AIChatbotMultiAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [sessionUser, setSessionUser] = useState("");
  const panelId = useId();

  useEffect(() => {
    const sync = () => setSessionUser(readSessionUser());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("customer-profile-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("customer-profile-updated", sync);
    };
  }, []);

  function toggleChat() {
    setSessionUser(readSessionUser());
    setHasOpened(true);
    setIsOpen((previous) => !previous);
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {hasOpened && (
        <div hidden={!isOpen}>
          <ChatPanel key={sessionUser || "guest"} id={panelId} sessionUser={sessionUser} isOpen={isOpen} onClose={() => setIsOpen(false)} />
        </div>
      )}
      <button type="button" onClick={toggleChat} aria-label={isOpen ? "Đóng Multi-Agent" : "Mở Multi-Agent"} aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
        className="group flex h-14 items-center gap-2.5 rounded-2xl bg-teal-700 px-4 text-white shadow-xl shadow-teal-900/20 transition hover:-translate-y-0.5 hover:bg-teal-800 active:translate-y-0">
        {isOpen ? <X size={22} /> : <MessageCircle size={24} />}
        <span className="hidden text-sm font-semibold sm:inline">{isOpen ? "Đóng chat" : "Trợ lý AI"}</span>
      </button>
    </div>
  );
}

// ==================== CHAT PANEL ====================

function ChatPanel({ id, sessionUser, isOpen, onClose }: { id: string; sessionUser: string; isOpen: boolean; onClose: () => void }) {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 640);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [input, setInput] = useState("");
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [stoppingMic, setStoppingMic] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | null>(null);
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});
  const [loadingList, setLoadingList] = useState(Boolean(sessionUser));
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [listError, setListError] = useState("");
  const [messageError, setMessageError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [pendingMessage, setPendingMessage] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [listVersion, setListVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const lock = useRef(false);
  const mounted = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const dialogTitleId = useId();
  const renameInputId = useId();

  const loggedIn = Boolean(sessionUser) && !authExpired;
  const activeConversation = conversations.find((item) => item.conversation_id === activeId);
  const busy = Boolean(operation);
  const historyReady = !activeId || (loadedId === activeId && !loadingMessages && !historyError);
  const visibleMessages = loadedId === activeId ? messages : [];
  const canInteract = loggedIn && !busy && !loadingList && !listError && historyReady && !dialog;
  const canSend = canInteract && (!activeId || approvalStatus === "IDLE") && approvals.length === 0;
  const canResolve = canInteract && Boolean(activeId) && approvalStatus === "WAITING_CONFIRMATION" && approvals.length > 0;
  const hasOrderApproval = approvals.some((approval) => approval.action === "create_order");
  const singleOrderApproval = approvals.length === 1 && hasOrderApproval;
  const singleCancelApproval = approvals.length === 1 && approvals[0].action === "cancel_order";
  const singleCartAction = approvals.length === 1 && isCartApprovalAction(approvals[0].action)
    ? approvals[0].action : null;
  const singleCartApproval = singleCartAction !== null;
  const singleDestructiveApproval = approvals.length === 1 && isDestructiveApproval(approvals[0].action);
  const singleSpecialApproval = singleOrderApproval || singleCancelApproval || singleCartApproval;
  const ApprovalIcon = singleCartAction ? cartApprovalUI[singleCartAction].icon : singleCancelApproval ? X : singleOrderApproval ? ShoppingBag : ShieldCheck;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // VOICE - SPEECH TO TEXT
  useEffect(() => {
    setRecognitionSupported(Boolean(getRecognitionConstructor()));
  }, []);

  const cancelRecognition = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try { recognition.abort(); } catch { /* Đã kết thúc */ }
    }
    setListening(false);
    setStoppingMic(false);
    setInterimTranscript("");
  }, []);

  // Dừng nhận diện giọng nói khi đổi hội thoại, đóng chat hoặc mất quyền thao tác.
  useEffect(() => {
    cancelRecognition();
    setVoiceError("");
  }, [activeId, isOpen, loggedIn, cancelRecognition]);

  useEffect(() => {
    if (!canSend) cancelRecognition();
  }, [canSend, cancelRecognition]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) cancelRecognition();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        recognition.onresult = null; recognition.onerror = null; recognition.onend = null;
        try { recognition.abort(); } catch { /* Đã kết thúc */ }
      }
    };
  }, [cancelRecognition]);

  function toggleMicrophone() {
    if (recognitionRef.current) {
      if (stoppingMic) return;
      setStoppingMic(true);
      try { recognitionRef.current.stop(); }
      catch { cancelRecognition(); }
      return;
    }
    if (!isOpen || !canSend || lock.current || readSessionUser() !== sessionUser) return;
    setVoiceError("");
    const Recognition = getRecognitionConstructor();
    if (!Recognition) { setVoiceError("Trình duyệt không hỗ trợ nhập giọng nói. Bạn vẫn có thể nhập văn bản."); return; }
    if (!window.isSecureContext) { setVoiceError("Microphone cần HTTPS hoặc localhost."); return; }
    try {
      const recognition = new Recognition();
      recognition.lang = "vi-VN";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;
      setListening(true);
      setStoppingMic(false);
      setInterimTranscript("");
      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition || readSessionUser() !== sessionUser) return;
        let finalText = "";
        let interimText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) finalText += ` ${result[0].transcript}`;
          else interimText += ` ${result[0].transcript}`;
        }
        if (finalText.trim()) setInput((previous) => [previous.trimEnd(), finalText.trim()].filter(Boolean).join(" "));
        setInterimTranscript(interimText.trim());
      };
      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        if (event.error !== "aborted") setVoiceError(speechError(event.error));
        cancelRecognition();
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false); setStoppingMic(false); setInterimTranscript("");
        inputRef.current?.focus();
      };
      recognition.start();
    } catch {
      cancelRecognition();
      setVoiceError("Không thể bật microphone. Vui lòng kiểm tra quyền truy cập.");
    }
  }

  // 1. GET - LIST CONVERSATIONS
  useEffect(() => {
    if (!loggedIn) {
      setConversations([]); setActiveId(null); setMessages([]); setLoadedId(null);
      setInput(""); setPendingMessage(""); setStreamingText(""); setDialog(null); setMenuId(null);
      setApprovals([]); setApprovalStatus(null); setDecisions({});
      setLoadingList(false);
      return;
    }
    let cancelled = false;
    setLoadingList(true); setListError("");
    async function load() {
      try {
        const data = await aiServiceMultiAgent.getConversations();
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (!Array.isArray(data.conversations)) throw new Error("Dữ liệu hội thoại không hợp lệ.");
        setConversations(data.conversations);
        setActiveId((current) => current && data.conversations.some((item) => item.conversation_id === current) ? current : data.conversations[0]?.conversation_id ?? null);
      } catch (error) {
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (isUnauthorized(error)) setAuthExpired(true);
        setListError(errorMessage(error, "Không thể tải danh sách hội thoại."));
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [loggedIn, listVersion, sessionUser]);

  // 2. GET - CONVERSATION MESSAGES
  useEffect(() => {
    if (!loggedIn || !activeId) {
      setMessages([]); setLoadedId(null); setLoadingMessages(false); setHistoryError(false);
      setApprovals([]); setApprovalStatus(null); setDecisions({});
      return;
    }
    let cancelled = false;
    const conversationId = activeId;
    setLoadingMessages(true); setLoadedId(null); setHistoryError(false); setMessageError("");
    setApprovals([]); setApprovalStatus(null); setDecisions({});
    async function load() {
      try {
        const data = await aiServiceMultiAgent.getConversationMessages(conversationId);
        const pending = await aiServiceMultiAgent.getPendingApprovals(conversationId);
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (!Array.isArray(data.messages)) throw new Error("Dữ liệu tin nhắn không hợp lệ.");
        setMessages(data.messages);
        setApprovals(pending.approvals); setApprovalStatus(pending.status); setDecisions({});
        setLoadedId(conversationId);
      } catch (error) {
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (isUnauthorized(error)) setAuthExpired(true);
        setHistoryError(true);
        setMessageError(errorMessage(error, "Không thể tải tin nhắn."));
      } finally {
        if (!cancelled) setLoadingMessages(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [activeId, loggedIn, historyVersion, sessionUser]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pendingMessage, streamingText, operation, loadedId, approvals]);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !lock.current) { setDialog(null); setDialogError(""); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  function stillCurrent() { return mounted.current && readSessionUser() === sessionUser; }
  function begin(kind: Operation) {
    if (!loggedIn || lock.current || readSessionUser() !== sessionUser) return false;
    cancelRecognition();
    lock.current = true; setOperation(kind); setMenuId(null); return true;
  }
  function finish() { lock.current = false; if (mounted.current) setOperation(null); }
  function report(error: unknown, setter: (value: string) => void, fallback: string) {
    if (!stillCurrent()) return;
    if (isUnauthorized(error)) setAuthExpired(true);
    setter(errorMessage(error, fallback));
  }
  function selectConversation(conversationId: string) {
    if (lock.current || dialog || loadingList || activeId === conversationId) return;
    cancelRecognition();
    setActiveId(conversationId); setInput(""); setMessageError(""); setMenuId(null);
    setLoadedId(null); setApprovals([]); setApprovalStatus(null); setDecisions({});
    if (window.innerWidth < 640) setSidebarOpen(false);
  }
  async function refreshConversations() {
    try {
      const data = await aiServiceMultiAgent.getConversations();
      if (stillCurrent() && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
        setListError("");
      }
    } catch (error) { report(error, setListError, "Không thể đồng bộ danh sách hội thoại."); }
  }

  // 3. POST - CREATE CONVERSATION
  async function createConversation() {
    if (loadingList || !historyReady || dialog || !loggedIn || lock.current) return;
    if (activeId && messages.length === 0 && approvalStatus === "IDLE") { setInput(""); setMessageError(""); inputRef.current?.focus(); return; }
    if (!begin("create")) return;
    setListError(""); setMessageError("");
    try {
      const data = await aiServiceMultiAgent.createConversation(activeId);
      if (!stillCurrent()) return;
      if (!data.conversation_id) throw new Error("API không trả về mã hội thoại.");
      const now = new Date().toISOString();
      setConversations((previous) => [{ conversation_id: data.conversation_id, title: data.title || NEW_TITLE, created_at: now, updated_at: now }, ...previous.filter((item) => item.conversation_id !== data.conversation_id)]);
      setActiveId(data.conversation_id); setInput("");
      setLoadedId(null); setApprovals([]); setApprovalStatus(null); setDecisions({});
      if (window.innerWidth < 640) setSidebarOpen(false);
    } catch (error) { report(error, setListError, "Không thể tạo cuộc trò chuyện."); }
    finally { finish(); }
  }

  // 4. POST - CHAT WITH MULTI AGENT (STREAMING)
  async function sendMessage() {
    const content = input.trim();
    if (!content || !canSend || recognitionRef.current || !begin("send")) return;
    setVoiceError("");
    const conversationId = activeId;
    setInput(""); setPendingMessage(content); setStreamingText(""); setMessageError("");
    try {
      const data = await aiServiceMultiAgent.chatStream(
        { message: content, conversationId },
        {
          onToken: (chunk) => {
            if (stillCurrent()) {
              setStreamingText((prev) => prev + chunk);
            }
          },
        },
      );
      if (!stillCurrent()) return;
      if (!data.conversation_id || typeof data.message !== "string" || !data.message.trim()) throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
      const now = new Date().toISOString();
      const serverId = data.conversation_id;
      const existing = conversations.find((item) => item.conversation_id === serverId);
      const newItem: Conversation = {
        conversation_id: serverId, title: existing && existing.title !== NEW_TITLE ? existing.title : content.slice(0, 50),
        created_at: existing?.created_at ?? now, updated_at: now,
      };
      setConversations((previous) => [newItem, ...previous.filter((item) => item.conversation_id !== serverId)]);
      const sent: ConversationMessage = { id: crypto.randomUUID(), role: "user", content, created_at: now };
      const answer: ConversationMessage = { id: crypto.randomUUID(), role: "assistant", content: data.message, created_at: now };
      setMessages((previous) => [...(conversationId ? previous : []), sent, answer]);
      setApprovals(data.approvals);
      setApprovalStatus(data.status === "COMPLETED" ? "IDLE" : "WAITING_CONFIRMATION");
      setDecisions({});
      setLoadedId(serverId); setActiveId(serverId); setPendingMessage(""); setStreamingText("");
      await refreshConversations();
    } catch (error) {
      if (stillCurrent()) {
        setInput(content);
        report(error, setMessageError, "Multi-Agent chưa thể xử lý yêu cầu.");
        // Không tự gửi lại: Backend có thể đã thực thi một thao tác ghi.
        // Với hội thoại chưa có ID, tải lại danh sách để người dùng kiểm tra.
        if (conversationId) {
          // Chặn gửi thêm cho tới khi người dùng kiểm tra trạng thái thực tế.
          setHistoryError(true);
        } else {
          setListVersion((v) => v + 1);
        }
      }
    } finally {
      if (stillCurrent()) {
        setPendingMessage("");
        setStreamingText("");
      }
      finish();
    }
  }

  // HITL: gửi quyết định của khách hàng, không gửi chữ "Xác nhận" vào LLM.
  async function resolveApprovals(selected: Record<string, boolean>) {
    if (!activeId || !canResolve) return;
    if (Object.keys(selected).length !== approvals.length
      || approvals.some((item) => typeof selected[item.interrupt_id] !== "boolean")) return;
    if (!begin("resume")) return;

    const conversationId = activeId;
    const content = approvals.map((item) => {
      const label = approvalActionLabels[item.action] ?? "thao tác";
      const decision = selected[item.interrupt_id] ? "Xác nhận" : "Từ chối";
      return `${decision} ${label}`;
    }).join("\n");
    setPendingMessage(content); setMessageError("");

    try {
      const data = await aiServiceMultiAgent.resume(conversationId, selected);
      if (!stillCurrent()) return;
      const now = new Date().toISOString();
      setMessages((previous) => [...previous,
        { id: crypto.randomUUID(), role: "user", content, created_at: now },
        { id: crypto.randomUUID(), role: "assistant", content: data.message, created_at: now },
      ]);
      setApprovals(data.approvals);
      setApprovalStatus(data.status === "COMPLETED" ? "IDLE" : "WAITING_CONFIRMATION");
      setDecisions({}); setPendingMessage("");
      await refreshConversations();
    } catch (error) {
      if (stillCurrent()) {
        // Không tự động gửi lại quyết định: PATCH có thể đã được thực thi.
        setHistoryError(true); setDecisions({});
        report(error, setMessageError, "Chưa xác định được kết quả. Hãy kiểm tra lịch sử trước khi tiếp tục.");
      }
    } finally {
      if (stillCurrent()) setPendingMessage("");
      finish();
    }
  }

  // 5. PATCH - RENAME CONVERSATION
  async function confirmRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = renameTitle.trim();
    if (dialog?.type !== "rename" || !title || title.length > 100 || title === dialog.conversation.title || !begin("rename")) return;
    setDialogError("");
    try {
      const data = await aiServiceMultiAgent.renameConversation(dialog.conversation.conversation_id, title);
      if (!stillCurrent()) return;
      setConversations((previous) => previous.map((item) => item.conversation_id === data.conversation_id ? { ...item, title: data.title, updated_at: data.updated_at } : item).sort((a,b) => b.updated_at.localeCompare(a.updated_at)));
      setDialog(null);
    } catch (error) { report(error, setDialogError, "Không thể đổi tên cuộc trò chuyện."); }
    finally { finish(); }
  }

  // 6. DELETE - DELETE CONVERSATION
  async function confirmDelete() {
    if (dialog?.type !== "delete" || !begin("delete")) return;
    setDialogError("");
    const conversationId = dialog.conversation.conversation_id;
    try {
      await aiServiceMultiAgent.deleteConversation(conversationId);
      if (!stillCurrent()) return;
      const remaining = conversations.filter((item) => item.conversation_id !== conversationId);
      setConversations(remaining);
      if (activeId === conversationId) {
        setActiveId(remaining[0]?.conversation_id ?? null); setMessages([]); setLoadedId(null); setInput(""); setMessageError("");
        setApprovals([]); setApprovalStatus(null); setDecisions({});
      }
      setDialog(null);
    } catch (error) { report(error, setDialogError, "Không thể xóa cuộc trò chuyện."); }
    finally { finish(); }
  }

  function openDialog(type: Dialog["type"], conversation: Conversation) {
    if (busy || !loggedIn || loadingList) return;
    setMenuId(null); setRenameTitle(conversation.title); setDialogError(""); setDialog({ type, conversation });
  }
  function closeDialog() { if (!lock.current) { setDialog(null); setDialogError(""); } }
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(); }
  }
  const status = operation === "resume" ? "Đang xử lý xác nhận..." : operation === "send" ? "Đang xử lý yêu cầu..." : operation === "create" ? "Đang tạo hội thoại..." : operation === "rename" ? "Đang đổi tên..." : operation === "delete" ? "Đang xóa hội thoại..." : approvalStatus === "WAITING_CONFIRMATION" ? "Đang chờ bạn xác nhận" : approvalStatus === "INCOMPLETE" ? "Lượt xử lý chưa hoàn tất" : activeConversation?.title || "Trợ lý bán lẻ công nghệ";

  return (
    <section id={id} aria-label="Trợ lý Multi-Agent" className="relative flex h-[min(720px,calc(100dvh-112px))] w-[min(940px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-800 shadow-2xl shadow-slate-900/20">
      {/* SIDEBAR */}
      {sidebarOpen && <>
        <button type="button" aria-label="Đóng lịch sử" onClick={() => setSidebarOpen(false)} className="absolute inset-0 z-20 bg-slate-900/30 sm:hidden" />
        <aside className="absolute inset-y-0 left-0 z-30 flex w-[248px] max-w-[85%] shrink-0 flex-col border-r border-slate-200 bg-slate-50 sm:static sm:z-auto">
          <div className="flex items-center justify-between px-4 pb-3 pt-4">
            <div><p className="text-xs font-medium uppercase tracking-wider text-slate-400">Không gian trò chuyện</p><h3 className="mt-1 text-sm font-semibold">Lịch sử hội thoại</h3></div>
            <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Ẩn lịch sử" className={iconButton}><PanelLeftClose size={18} /></button>
          </div>
          <div className="px-3 pb-4"><button type="button" disabled={!loggedIn || busy || loadingList || !historyReady || !!dialog} onClick={() => void createConversation()} className={`${primaryButton} w-full`}>
            {operation === "create" ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={18} />} Cuộc trò chuyện mới
          </button></div>
          <div className="flex items-center justify-between px-4 pb-2"><span className="text-xs font-medium text-slate-500">Gần đây</span><button type="button" title="Tải lại danh sách" aria-label="Tải lại danh sách" disabled={!loggedIn || busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 disabled:opacity-40"><RefreshCw size={14} className={loadingList ? "animate-spin" : ""} /></button></div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
            {!loggedIn && <p className="px-2 py-3 text-xs leading-5 text-slate-500">Đăng nhập để xem lịch sử trò chuyện.</p>}
            {loadingList && <p className="flex items-center gap-2 px-2 py-3 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" /> Đang tải hội thoại...</p>}
            {listError && <p role="alert" className="rounded-xl bg-red-50 p-2.5 text-xs leading-5 text-red-700">{listError}</p>}
            {loggedIn && !loadingList && !listError && !conversations.length && <p className="px-2 py-3 text-xs leading-5 text-slate-400">Chưa có cuộc trò chuyện nào.</p>}
            {conversations.map((item) => {
              const selected = activeId === item.conversation_id;
              return <div key={item.conversation_id} className={`relative flex flex-wrap items-center gap-1 rounded-xl border ${selected ? "border-teal-100 bg-teal-50 text-teal-800" : "border-transparent text-slate-600 hover:bg-slate-100"}`}>
                <button type="button" disabled={busy || loadingList || !!dialog} aria-pressed={selected} onClick={() => selectConversation(item.conversation_id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-3 text-left disabled:cursor-not-allowed"><MessageSquare size={16} className="shrink-0" /><span className="truncate text-xs font-medium" title={item.title}>{item.title}</span></button>
                <button type="button" aria-label="Tùy chọn hội thoại" aria-expanded={menuId === item.conversation_id} disabled={busy || loadingList || !!dialog} onClick={(event) => { event.stopPropagation(); setMenuId((current) => current === item.conversation_id ? null : item.conversation_id); }} className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-40"><MoreHorizontal size={17} /></button>
                {menuId === item.conversation_id && <div onClick={(e) => e.stopPropagation()} className="mx-1 mb-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                  <button type="button" onClick={() => openDialog("rename", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-slate-50"><Pencil size={14} /> Đổi tên</button>
                  <button type="button" onClick={() => openDialog("delete", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs text-red-600 hover:bg-red-50"><Trash2 size={14} /> Xóa hội thoại</button>
                </div>}
              </div>;
            })}
          </div>
          <div className="border-t border-slate-200 p-4"><div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={19} /></div><div><p className="text-xs font-semibold">Multi-Agent Assistant</p><p className="mt-0.5 text-[11px] text-slate-400">Hệ thống điều phối AI</p></div></div></div>
        </aside>
      </>}
      {/* MAIN CHAT */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-3 py-3 sm:px-5">
          {!sidebarOpen && <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Mở lịch sử" className={iconButton}><PanelLeftOpen size={19} /></button>}
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-teal-700 text-white"><Bot size={23} /></div>
          <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">AI Multi-Agent</h2><p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">{busy && <LoaderCircle size={12} className="shrink-0 animate-spin" />}{status}</p></div>
          <button type="button" onClick={() => void createConversation()} disabled={!loggedIn || busy || loadingList || !historyReady || !!dialog} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className={iconButton}><Plus size={19} /></button>
          <button type="button" onClick={onClose} aria-label="Thu nhỏ" className={iconButton}><Minus size={19} /></button>
          <button type="button" onClick={onClose} aria-label="Đóng chatbot" className={iconButton}><X size={20} /></button>
        </header>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-slate-50/70 to-white px-3 py-5 sm:px-6" aria-live="polite">
          {!loggedIn ? <div className="flex h-full flex-col items-center justify-center text-center"><div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500"><LogIn size={25} /></div><h3 className="font-semibold">{authExpired ? "Vui lòng đăng nhập lại" : "Chào mừng bạn"}</h3><p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">Đăng nhập tài khoản khách hàng để sử dụng trợ lý AI và lưu lịch sử hội thoại.</p></div>
            : loadingList || (activeId && (loadingMessages || (!historyError && loadedId !== activeId))) ? <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={19} className="animate-spin text-teal-700" /> Đang tải cuộc trò chuyện...</div>
            : <>
              {!visibleMessages.length && !pendingMessage && !historyError && <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
                <div className="mb-5 grid h-16 w-16 place-items-center rounded-[22px] bg-teal-50 text-teal-700 ring-1 ring-teal-100"><Sparkles size={30} /></div>
                <h3 className="text-xl font-bold tracking-tight text-slate-900">Xin chào! Tôi có thể giúp gì?</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Trò chuyện với trợ lý AI của hệ thống bán lẻ công nghệ. Các tính năng sẽ được mở rộng theo từng Agent.</p>
                <div className="mt-5 grid w-full max-w-md gap-2 sm:grid-cols-2">{["Bạn có thể làm gì?", "Xin chào, hãy giới thiệu về bạn"].map((prompt) => <button key={prompt} type="button" disabled={!canSend} onClick={() => { setInput(prompt); inputRef.current?.focus(); }} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-xs font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 disabled:opacity-40">{prompt}<ArrowUpRight size={15} className="shrink-0" /></button>)}</div>
              </div>}
              <div className="space-y-5">
                {visibleMessages.map((message, index) => {
                  // Thẻ HITL đang chờ xác nhận đã hiển thị toàn bộ thông tin cần thiết.
                  if (index === visibleMessages.length - 1 && (
                    (hasOrderApproval && isRawOrderConfirmation(message)) || matchesCancelApproval(message, approvals) || matchesCartApproval(message, approvals)
                  )) return null;
                  return <MessageBubble key={message.id} message={message} />;
                })}
                {pendingMessage && <MessageBubble message={{ id: "pending", role: "user", content: pendingMessage, created_at: "" }} />}
                {operation === "send" && pendingMessage && streamingText ? (
                  <MessageBubble message={{ id: "streaming", role: "assistant", content: streamingText, created_at: "" }} />
                ) : (operation === "send" || operation === "resume") && pendingMessage ? (
                  <div className="flex items-start gap-2.5"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={18} /></div><div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-100 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm"><LoaderCircle size={16} className="animate-spin text-teal-700" /> AI đang xử lý...</div></div>
                ) : null}
                {activeId && loadedId === activeId && approvals.length > 0 && (
                  <div className={`ml-0 space-y-3 rounded-2xl border bg-white p-4 shadow-sm sm:ml-10 ${singleDestructiveApproval ? "border-red-200" : "border-teal-200"}`}>
                    <div className="flex items-center gap-2.5">
                      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${singleDestructiveApproval ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-700"}`}><ApprovalIcon size={20} /></div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900">{singleOrderApproval ? "Xác nhận đặt hàng" : singleCancelApproval ? "Xác nhận hủy đơn hàng" : singleCartAction ? `Xác nhận ${cartApprovalUI[singleCartAction].title.toLocaleLowerCase("vi-VN")}` : "Xác nhận thao tác"}</h3>
                        <p className="mt-0.5 text-xs text-slate-500">Vui lòng kiểm tra thông tin trước khi xác nhận.</p>
                      </div>
                    </div>
                    {approvals.map((approval) => (
                      <div key={approval.interrupt_id} className={singleSpecialApproval ? "space-y-3" : "space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4"}>
                        {approval.action === "create_order" ? <>
                          {!singleOrderApproval && <p className="text-sm font-semibold text-slate-800">Xác nhận đặt hàng</p>}
                          <OrderConfirmation data={approval.data} />
                        </> : approval.action === "cancel_order" ? <>
                          {!singleCancelApproval && <p className="text-sm font-semibold text-slate-800">Xác nhận hủy đơn hàng</p>}
                          <CancelOrderConfirmation data={approval.data} />
                        </> : isCartApprovalAction(approval.action) ? <>
                          <CartConfirmation action={approval.action} data={approval.data} />
                        </> : <>
                          <p className="break-words text-sm font-semibold text-slate-800">{approval.message}</p>
                          <dl className="divide-y divide-slate-200/70 rounded-xl bg-slate-50 px-3">
                            {Object.entries(approval.data).map(([key, value]) => (
                              <div key={key} className="grid gap-1 py-2.5 text-xs sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                                <dt className="font-medium text-slate-500">{approvalFieldLabels[key] ?? key}</dt>
                                <dd className="min-w-0 whitespace-pre-wrap break-words font-semibold leading-5 text-slate-800 [overflow-wrap:anywhere]">{formatApprovalValue(key, value)}</dd>
                              </div>
                            ))}
                          </dl>
                        </>}
                        <div className="flex flex-wrap justify-end gap-2">
                          {[false, true].map((approved) => (
                            <button key={String(approved)} type="button" disabled={!canResolve}
                              aria-pressed={approvals.length > 1 ? decisions[approval.interrupt_id] === approved : undefined}
                              onClick={() => {
                                if (approvals.length === 1) void resolveApprovals({ [approval.interrupt_id]: approved });
                                else setDecisions((prev) => ({ ...prev, [approval.interrupt_id]: approved }));
                              }}
                              className={`${approved ? (isDestructiveApproval(approval.action) ? "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40" : primaryButton) : "inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"} ${approvals.length > 1 && decisions[approval.interrupt_id] === approved ? (isDestructiveApproval(approval.action) && approved ? "ring-2 ring-red-500 ring-offset-2" : "ring-2 ring-teal-500 ring-offset-2") : ""}`}>
                              {approved ? (approval.action === "cancel_order" ? <X size={16} /> : isDestructiveApproval(approval.action) ? <Trash2 size={16} /> : <Check size={16} />) : (isDestructiveApproval(approval.action) ? <ShieldCheck size={16} /> : <X size={16} />)}
                              {approvalButtonLabel(approval.action, approved)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {approvals.length > 1 && <button type="button" className={`${primaryButton} w-full`} disabled={!canResolve || approvals.some((a) => typeof decisions[a.interrupt_id] !== "boolean")} onClick={() => void resolveApprovals(decisions)}>Gửi các quyết định</button>}
                    {operation === "resume" && <p className="flex items-center gap-2 text-xs text-teal-700"><LoaderCircle size={15} className="animate-spin" /> Đang xử lý quyết định...</p>}
                  </div>
                )}
                {activeId && loadedId === activeId && approvalStatus === "INCOMPLETE" && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Lượt xử lý trước chưa hoàn tất. Hãy kiểm tra lại trạng thái trước khi tiếp tục. Không tự gửi lại yêu cầu. <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="font-semibold underline disabled:opacity-40">Kiểm tra lại</button></div>}
              </div>
            </>}
        </div>
        {/* COMPOSER */}
        <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="shrink-0 border-t border-slate-100 bg-white p-3 sm:px-5 sm:pb-4">
          {messageError && <div role="alert" className="mb-2 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"><AlertTriangle size={15} className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1 break-words">{messageError}{activeId && <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="ml-2 font-semibold underline underline-offset-2 disabled:opacity-40">Kiểm tra lịch sử</button>}</div></div>}
          {listError && !sidebarOpen && <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{listError} <button type="button" disabled={busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="font-semibold underline">Tải lại</button></p>}
          {voiceError && <div role="alert" className="mb-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span className="flex-1">{voiceError}</span>
            <button type="button" onClick={() => setVoiceError("")} aria-label="Đóng thông báo giọng nói"><X size={15} /></button>
          </div>}
          {listening && <div role="status" className="mb-2 flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-800">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" />
            <span className="min-w-0 break-words">{stoppingMic ? "Đang hoàn tất nhận diện..." : interimTranscript || "Đang nghe... Hãy nói bằng tiếng Việt."}</span>
          </div>}
          <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-100">
            <textarea ref={inputRef} aria-label="Nội dung tin nhắn" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={!loggedIn ? "Đăng nhập để trò chuyện..." : approvalStatus === "WAITING_CONFIRMATION" ? "Vui lòng xác nhận hoặc hủy thao tác..." : approvalStatus === "INCOMPLETE" ? "Lượt xử lý trước chưa hoàn tất..." : "Nhập câu hỏi của bạn..."} disabled={!canSend} rows={2} className="max-h-32 min-h-11 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm leading-5 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed" />
            <button type="button" onClick={toggleMicrophone} disabled={!canSend || !recognitionSupported || stoppingMic}
              aria-label={listening ? "Dừng nhận diện giọng nói" : "Nhập bằng giọng nói"} aria-pressed={listening}
              title={!recognitionSupported ? "Trình duyệt không hỗ trợ nhập giọng nói" : listening ? "Dừng ghi âm" : "Nhập bằng giọng nói (tiếng Việt)"}
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40 ${listening ? "bg-red-100 text-red-600 ring-1 ring-red-200 hover:bg-red-200" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-teal-50 hover:text-teal-700"}`}>
              {stoppingMic ? <LoaderCircle size={18} className="animate-spin" /> : listening ? <MicOff size={19} /> : <Mic size={19} />}
            </button>
            <button type="submit" aria-label="Gửi tin nhắn" disabled={!canSend || listening || !input.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-700 text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40">{operation === "send" ? <LoaderCircle size={19} className="animate-spin" /> : <Send size={18} />}</button>
          </div>
          <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">Enter để gửi · Shift + Enter để xuống dòng · AI có thể đưa ra thông tin chưa chính xác.</p>
          {recognitionSupported && <p className="mt-1 text-center text-[10px] leading-4 text-slate-400">Microphone nhập văn bản, không tự gửi. Dịch vụ giọng nói có thể xử lý âm thanh qua máy chủ bên ngoài.</p>}
        </form>
      </div>
      {/* RENAME / DELETE DIALOG */}
      {dialog && <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDialog(); }}>
        <div role="dialog" aria-modal="true" aria-labelledby={dialogTitleId} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <div className="mb-4 flex items-start gap-3"><div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${dialog.type === "delete" ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-700"}`}>{dialog.type === "delete" ? <AlertTriangle size={21} /> : <Pencil size={20} />}</div><div className="min-w-0 flex-1"><h3 id={dialogTitleId} className="text-base font-bold">{dialog.type === "delete" ? "Xóa cuộc trò chuyện?" : "Đổi tên cuộc trò chuyện"}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{dialog.type === "delete" ? "Lịch sử tin nhắn và checkpoint liên quan sẽ bị xóa." : "Đặt tên để dễ tìm lại hội thoại."}</p></div><button type="button" disabled={busy} onClick={closeDialog} aria-label="Đóng hộp thoại" className={iconButton}><X size={18} /></button></div>
          {dialog.type === "rename" ? <form onSubmit={confirmRename}>
            <label htmlFor={renameInputId} className="mb-2 block text-xs font-semibold text-slate-600">Tên mới</label><input id={renameInputId} autoFocus maxLength={100} disabled={busy} value={renameTitle} onChange={(e) => { setRenameTitle(e.target.value); setDialogError(""); }} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" /><p className="mt-1 text-right text-xs text-slate-400">{renameTitle.length}/100</p>
            {dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
            <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="submit" disabled={busy || !renameTitle.trim() || renameTitle.trim() === dialog.conversation.title} className={primaryButton}>{operation === "rename" && <LoaderCircle size={16} className="animate-spin" />} Lưu thay đổi</button></div>
          </form> : <>
            <p className="break-words rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">{dialog.conversation.title}</p>{dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
            <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="button" disabled={busy} onClick={() => void confirmDelete()} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">{operation === "delete" && <LoaderCircle size={16} className="animate-spin" />} Xóa hội thoại</button></div>
          </>}
        </div>
      </div>}
    </section>
  );
}

// ==================== MESSAGE BUBBLE ====================

function MessageBubble({ message }: { message: ConversationMessage }) {
  const user = message.role === "user";
  const rawCancel = parseRawCancelConfirmation(message);
  const rawCart = parseRawCartConfirmation(message);
  return <div className={`flex items-start gap-2.5 ${user ? "justify-end" : "justify-start"}`}>
    {!user && <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700"><Bot size={18} /></div>}
    <div className={`min-w-0 max-w-[88%] ${user ? "text-right" : "text-left"}`}>
      {!user && <p className="mb-1 text-[11px] font-semibold text-slate-500">AI Assistant</p>}
      <div className={`min-w-0 break-words rounded-2xl px-3.5 py-2.5 text-left text-sm leading-6 [overflow-wrap:anywhere] ${user ? "whitespace-pre-wrap rounded-tr-sm bg-teal-700 text-white" : "rounded-tl-sm border border-slate-100 bg-white text-slate-700 shadow-sm"}`}>
        {user ? message.content : rawCart ? <div className="space-y-2">
          <p className="font-semibold text-slate-900">Yêu cầu {cartApprovalUI[rawCart.action].title.toLocaleLowerCase("vi-VN")}</p>
          <CartConfirmation action={rawCart.action} data={rawCart.data} historical />
        </div> : rawCancel ? <div className="space-y-2">
          <p className="font-semibold text-slate-900">Yêu cầu hủy đơn hàng</p>
          <dl className="space-y-1.5"><OrderInfoRow label="Mã đơn hàng" value={rawCancel.order_code} /><OrderInfoRow label="Tổng giá trị" value={orderMoney(rawCancel.order_total_amount)} /></dl>
        </div> : <MarkdownMessage content={isRawOrderConfirmation(message)
          ? "Thông tin đơn hàng đã được gửi để bạn kiểm tra và xác nhận."
          : message.content} />}
      </div>
      {message.created_at && <p className="mt-1 px-1 text-[10px] text-slate-400">{timeLabel(message.created_at)}</p>}
    </div>
  </div>;
}
