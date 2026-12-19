"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { OrderReportResponse } from "@/lib/axios/services/admin-services/report/order_service";
import type { InventoryReportResponse, InventoryReportStockStatus } from "@/lib/axios/services/admin-services/report/inventory_service";

// ============================================================
// TYPES & CONSTANTS
// ============================================================

type OrderData = OrderReportResponse["data"];
type InventoryData = InventoryReportResponse["data"];

type ReportFilters = {
  branchId: number | null;
  startDate: string;
  endDate: string;
};

type ReportPrintProps = {
  branchName: string;
  filters: ReportFilters;
  order?: OrderData | null;
  inventory?: InventoryData | null;
};

type Metric = { label: string; value: string };
type Series = { label: string; color: string; values: number[] };

const PRINT_ID = "smarthub-report-print";
const NUMBER = new Intl.NumberFormat("vi-VN");
const COMPACT = new Intl.NumberFormat("vi-VN", {
  notation: "compact", maximumFractionDigits: 1,
});
const PERCENT = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

function money(value: string) {
  // Giữ chính xác chuỗi Decimal từ Backend khi hiển thị tiền.
  if (!/^\d+(\.\d+)?$/.test(value)) return "—";
  const [whole, decimal = ""] = value.split(".");
  const fraction = decimal.replace(/0+$/, "");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${fraction ? `,${fraction}` : ""} đ`;
}

function day(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join("/") : value;
}

function timestamp(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(date) : "—";
}

function sameScope(actual: OrderData["filters"], expected: ReportFilters) {
  return actual.branchId === expected.branchId &&
    actual.scope === (expected.branchId === null ? "ALL" : "BRANCH") &&
    actual.startDate === expected.startDate && actual.endDate === expected.endDate;
}

// ============================================================
// REUSABLE PRINT COMPONENTS
// ============================================================

function MetricsTable({ rows }: { rows: Metric[] }) {
  return (
    <table className="rp-table">
      <thead><tr><th scope="col">Chỉ tiêu</th><th scope="col" className="rp-number">Giá trị</th></tr></thead>
      <tbody>{rows.map(row => (
        <tr key={row.label}><td>{row.label}</td><td className="rp-number rp-bold">{row.value}</td></tr>
      ))}</tbody>
    </table>
  );
}

function PrintBlock({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rp-block"><h3>{title}</h3>{children}</section>;
}

function Distribution({ rows, unit }: {
  rows: { label: string; total: number; color: string }[];
  unit: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  if (!rows.length || total === 0) return <p className="rp-note">Không có số liệu phát sinh.</p>;
  return <div className="rp-distribution">
    {rows.map(row => {
      const ratio = row.total / total * 100;
      return <div key={row.label} className="rp-bar-row">
        <div className="rp-bar-label"><span>{row.label}</span><strong>{NUMBER.format(row.total)} {unit} · {PERCENT.format(ratio)}%</strong></div>
        <div className="rp-track"><div className="rp-bar" style={{ width: `${ratio}%`, backgroundColor: row.color }} /></div>
      </div>;
    })}
  </div>;
}

// Native SVG: biểu đồ vừa chiều ngang trang A4, không cần thư viện.
function LineChart({ dates, series, unit }: { dates: string[]; series: Series[]; unit: string }) {
  if (!dates.length || !series.length) return <p className="rp-note">Không có dữ liệu biểu đồ.</p>;
  const width = 700, height = 205, left = 72, right = 25, top = 16, bottom = 165;
  const maxValue = Math.max(1, ...series.flatMap(s => s.values));
  const rawStep = Math.max(1, maxValue / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const x = (index: number) => dates.length === 1 ? (left + width - right) / 2 : left + index / (dates.length - 1) * (width - left - right);
  const y = (value: number) => bottom - value / yMax * (bottom - top);
  const tickIndices = Array.from(new Set(Array.from({ length: Math.min(6, dates.length) }, (_, i) => Math.round(i * (dates.length - 1) / Math.max(1, Math.min(6, dates.length) - 1)))));

  return <div className="rp-chart">
    <p className="rp-note">Đơn vị: {unit}</p>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Biểu đồ ${series.map(s => s.label).join(", ")} theo ngày`}>
      {Array.from({ length: 5 }, (_, index) => <g key={index}>
        <line x1={left} x2={width - right} y1={y(step * index)} y2={y(step * index)} stroke="#cbd5e1" strokeDasharray={index ? "4 4" : undefined} />
        <text x={left - 8} y={y(step * index) + 4} textAnchor="end" fontSize="11" fill="#475569">{COMPACT.format(step * index)}</text>
      </g>)}
      {tickIndices.map((index, i) => <text key={index} x={x(index)} y={bottom + 19} textAnchor={tickIndices.length === 1 ? "middle" : i === 0 ? "start" : i === tickIndices.length - 1 ? "end" : "middle"} fontSize="10" fill="#475569">{day(dates[index])}</text>)}
      {series.map(s => <g key={s.label}>
        {dates.length === 1 ? <circle cx={x(0)} cy={y(s.values[0] ?? 0)} r="3.5" fill={s.color} /> : <polyline points={s.values.map((value, i) => `${x(i)},${y(value)}`).join(" ")} stroke={s.color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" fill="none" />}
      </g>)}
    </svg>
    <div className="rp-legend">{series.map(s => <span key={s.label}><i style={{ backgroundColor: s.color }} />{s.label}</span>)}</div>
  </div>;
}

// ============================================================
// ORDER REPORT
// ============================================================

function OrderPrint({ data, heading }: { data: OrderData; heading: string }) {
  const { summary: s, charts: c } = data;
  const daily = [...c.dailyGrowth].sort((a, b) => a.date.localeCompare(b.date));
  const dates = daily.map(item => item.date);
  const statusColors: Record<string, string> = {
    PENDING: "#d97706", CONFIRMED: "#7c3aed", PROCESSING: "#6366f1",
    READY_FOR_PICKUP: "#0891b2", SHIPPING: "#2563eb", DELIVERED: "#0d9488",
    COMPLETED: "#059669", CANCELLED: "#e11d48", FAILED: "#b91c1c",
  };
  return <section className="rp-section">
    <h2>{heading}</h2>
    <p className="rp-note">Cập nhật dữ liệu: {timestamp(data.generatedAt)}</p>
    <PrintBlock title="1. Tổng hợp doanh thu và đơn hàng">
      <MetricsTable rows={[
        { label: "Tổng doanh thu", value: money(s.totalRevenue) },
        { label: "Giá trị đơn hàng trung bình", value: money(s.averageOrderValue) },
        { label: "Số đơn ghi nhận doanh thu", value: NUMBER.format(s.revenueOrders) },
        { label: "Tổng số đơn hàng", value: NUMBER.format(s.totalOrders) },
        { label: "Đơn chờ xác nhận", value: NUMBER.format(s.pendingOrders) },
        { label: "Đơn đang xử lý", value: NUMBER.format(s.processingOrders) },
        { label: "Đơn hoàn thành", value: NUMBER.format(s.completedOrders) },
        { label: "Đơn đã hủy", value: NUMBER.format(s.cancelledOrders) },
        { label: "Đơn thất bại", value: NUMBER.format(s.failedOrders) },
        { label: "Tỷ lệ hủy đơn", value: `${PERCENT.format(s.cancellationRate)}%` },
        { label: "Số sản phẩm bán ra", value: NUMBER.format(s.totalProductsSold) },
      ]} />
      <p className="rp-note">Doanh thu chỉ tính đơn COMPLETED và PAID, theo ngày tạo đơn hàng trong kỳ.</p>
    </PrintBlock>
    <PrintBlock title="2. Doanh thu theo ngày">
      <LineChart dates={dates} unit="VNĐ" series={[{ label: "Doanh thu", color: "#059669", values: daily.map(i => Number(i.revenue)) }]} />
    </PrintBlock>
    <PrintBlock title="3. Số đơn hàng theo ngày">
      <LineChart dates={dates} unit="Đơn hàng" series={[{ label: "Đơn hàng", color: "#2563eb", values: daily.map(i => i.totalOrders) }]} />
    </PrintBlock>
    <PrintBlock title="4. Phân bố trạng thái đơn hàng">
      <Distribution unit="đơn" rows={c.statusDistribution.map(i => ({ label: i.label, total: i.total, color: statusColors[i.status] || "#64748b" }))} />
    </PrintBlock>
    <PrintBlock title="5. Top 5 SKU bán chạy">
      {c.bestSellingProducts.length ? <table className="rp-table">
        <thead><tr><th scope="col">STT</th><th scope="col">Sản phẩm</th><th scope="col">SKU</th><th scope="col" className="rp-number">Số lượng</th></tr></thead>
        <tbody>{[...c.bestSellingProducts].sort((a, b) => b.quantity - a.quantity).slice(0, 5).map((item, index) => <tr key={item.sku}>
          <td>{index + 1}</td><td>{item.productName}</td><td className="rp-sku">{item.sku}</td><td className="rp-number rp-bold">{NUMBER.format(item.quantity)}</td>
        </tr>)}</tbody>
      </table> : <p className="rp-note">Không có sản phẩm bán ra trong kỳ.</p>}
    </PrintBlock>
  </section>;
}

// ============================================================
// INVENTORY REPORT
// ============================================================

const STOCK_LABELS: Record<InventoryReportStockStatus, string> = {
  IN_STOCK: "Còn hàng bình thường",
  LOW_STOCK: "Sắp hết hàng",
  OUT_OF_STOCK: "Hết hàng",
};
const STOCK_PRIORITY: Record<InventoryReportStockStatus, number> = {
  OUT_OF_STOCK: 0, LOW_STOCK: 1, IN_STOCK: 2,
};

function StockStatusText({ status }: { status: InventoryReportStockStatus }) {
  return <span className={`rp-stock-status rp-stock-${status.toLowerCase()}`}>{STOCK_LABELS[status]}</span>;
}

// In toàn bộ SKU trong phạm vi báo cáo, không phụ thuộc phân trang,
// tìm kiếm hoặc bộ lọc cục bộ của bảng SKU trên giao diện.
function StockDetailsPrint({ data }: { data: InventoryData }) {
  const allScope = data.filters.scope === "ALL";
  const items = [...data.stockDetails].sort((a, b) =>
    STOCK_PRIORITY[a.status] - STOCK_PRIORITY[b.status] ||
    a.quantity - b.quantity || a.sku.localeCompare(b.sku),
  );
  const warehouseRows = allScope ? items.flatMap(item =>
    item.warehouses.map(w => ({ sku: item.sku, inventorySkuId: item.inventorySkuId, ...w })),
  ).sort((a, b) =>
    a.inventoryId - b.inventoryId || STOCK_PRIORITY[a.status] - STOCK_PRIORITY[b.status] ||
    a.quantity - b.quantity || a.sku.localeCompare(b.sku),
  ) : [];

  return <>
    <section className="rp-block rp-flow-block">
      <h3>6. Danh sách tồn kho theo SKU</h3>
      <p className="rp-note">
        {allScope ? "Số lượng tổng hợp tại tất cả kho trong phạm vi báo cáo, bao gồm kho trung tâm nếu có." : "Số lượng tại kho thuộc chi nhánh đang xem."}
        {" "}Danh sách đầy đủ {NUMBER.format(items.length)} SKU, ưu tiên hết hàng và sắp hết hàng.
        Ngưỡng sắp hết hàng: 1–{NUMBER.format(data.filters.lowStockThreshold)} đơn vị.
      </p>
      {items.length ? <table className="rp-table rp-stock-table">
        <colgroup><col style={{ width: "8%" }} /><col style={{ width: "48%" }} /><col style={{ width: "18%" }} /><col style={{ width: "26%" }} /></colgroup>
        <thead><tr><th scope="col">STT</th><th scope="col">Mã SKU</th><th scope="col" className="rp-number">Tồn kho</th><th scope="col">Trạng thái</th></tr></thead>
        <tbody>{items.map((item, index) => <tr key={item.inventorySkuId}>
          <td>{index + 1}</td><td className="rp-sku">{item.sku}</td>
          <td className="rp-number rp-bold">{NUMBER.format(item.quantity)}</td><td><StockStatusText status={item.status} /></td>
        </tr>)}</tbody>
      </table> : <p className="rp-note">Không có SKU được ghi nhận tồn kho trong phạm vi báo cáo.</p>}
      <p className="rp-note">Chỉ tính SKU có bản ghi tồn kho. SKU chưa được phân bổ vào kho không được xem là hết hàng. Số liệu là tồn kho hiện tại, không phải tồn kho tại ngày kết thúc kỳ báo cáo.</p>
    </section>
    {allScope && <section className="rp-block rp-flow-block">
      <h3>7. Chi tiết tồn kho SKU tại từng kho</h3>
      <p className="rp-note">Danh sách {NUMBER.format(warehouseRows.length)} bản ghi tồn kho, nhóm theo mã kho và ưu tiên hàng hết, sắp hết tại chính kho đó. Trạng thái tại một kho có thể khác trạng thái tổng hợp toàn chuỗi.</p>
      {warehouseRows.length ? <table className="rp-table rp-stock-table">
        <colgroup><col style={{ width: "12%" }} /><col style={{ width: "14%" }} /><col style={{ width: "38%" }} /><col style={{ width: "14%" }} /><col style={{ width: "22%" }} /></colgroup>
        <thead><tr><th scope="col">Mã kho</th><th scope="col">Mã CN</th><th scope="col">Mã SKU</th><th scope="col" className="rp-number">Tồn kho</th><th scope="col">Trạng thái</th></tr></thead>
        <tbody>{warehouseRows.map(row => <tr key={`${row.inventorySkuId}-${row.inventoryId}`}>
          <td>#{row.inventoryId}</td><td>#{row.branchId}</td><td className="rp-sku">{row.sku}</td>
          <td className="rp-number rp-bold">{NUMBER.format(row.quantity)}</td><td><StockStatusText status={row.status} /></td>
        </tr>)}</tbody>
      </table> : <p className="rp-note">Không có bản ghi tồn kho tại các kho.</p>}
      <p className="rp-note">Mã CN: mã chi nhánh. Chỉ hiển thị các cặp SKU và kho có bản ghi trong Inventory-service.</p>
    </section>}
  </>;
}

function InventoryPrint({ data, heading, newPage }: { data: InventoryData; heading: string; newPage: boolean }) {
  const { summary: s, charts: c } = data;
  const daily = [...c.dailyGrowth].sort((a, b) => a.date.localeCompare(b.date));
  const colors = { IN_STOCK: "#059669", LOW_STOCK: "#d97706", OUT_OF_STOCK: "#e11d48" };
  return <section className={`rp-section${newPage ? " rp-new-page" : ""}`}>
    <h2>{heading}</h2>
    <p className="rp-note">Cập nhật dữ liệu: {timestamp(data.generatedAt)}</p>
    <PrintBlock title="1. Tình hình tồn kho hiện tại">
      <MetricsTable rows={[
        { label: "Tổng số kho", value: NUMBER.format(s.totalInventories) },
        { label: "Tổng số lượng tồn kho", value: NUMBER.format(s.totalStockQuantity) },
        { label: "Tổng SKU được quản lý", value: NUMBER.format(s.totalSkus) },
        { label: "SKU còn hàng (bao gồm sắp hết)", value: NUMBER.format(s.inStockSkus) },
        { label: "SKU còn hàng bình thường", value: NUMBER.format(s.normalStockSkus) },
        { label: "SKU sắp hết hàng", value: NUMBER.format(s.lowStockSkus) },
        { label: "SKU hết hàng", value: NUMBER.format(s.outOfStockSkus) },
      ]} />
      <p className="rp-note">Tồn kho là số liệu hiện tại, không phải tồn kho tại ngày kết thúc kỳ. Ngưỡng sắp hết: 1–{NUMBER.format(data.filters.lowStockThreshold)} đơn vị/SKU.</p>
    </PrintBlock>
    <PrintBlock title="2. Phân bố tình trạng tồn kho">
      <Distribution unit="SKU" rows={c.stockStatusDistribution.map(i => ({ label: i.label, total: i.total, color: colors[i.status] || "#64748b" }))} />
    </PrintBlock>
    <PrintBlock title="3. Tổng hợp giao dịch kho trong kỳ">
      <MetricsTable rows={[
        { label: "Tổng số phiếu giao dịch", value: NUMBER.format(s.totalTransactions) },
        { label: "Số lượng nhập kho", value: NUMBER.format(s.totalImportQuantity) },
        { label: "Số lượng xuất kho", value: NUMBER.format(s.totalExportQuantity) },
        { label: "Số lượng chuyển vào", value: NUMBER.format(s.totalTransferInQuantity) },
        { label: "Số lượng chuyển ra", value: NUMBER.format(s.totalTransferOutQuantity) },
        { label: "Số lượng điều chỉnh", value: NUMBER.format(s.totalAdjustmentQuantity) },
      ]} />
      <p className="rp-note">Nhập/xuất và chuyển kho là các loại giao dịch riêng. Điều chỉnh là khối lượng điều chỉnh, không phải biến động ròng.</p>
    </PrintBlock>
    <PrintBlock title="4. Chi tiết theo loại giao dịch">
      <table className="rp-table">
        <thead><tr><th scope="col">Loại giao dịch</th><th scope="col" className="rp-number">Số phiếu</th><th scope="col" className="rp-number">Số lượng</th></tr></thead>
        <tbody>{c.transactionDistribution.map(i => <tr key={i.type}><td>{i.label}</td><td className="rp-number">{NUMBER.format(i.totalTransactions)}</td><td className="rp-number rp-bold">{NUMBER.format(i.totalQuantity)}</td></tr>)}</tbody>
      </table>
    </PrintBlock>
    <PrintBlock title="5. Nhập, xuất và chuyển kho theo ngày">
      <LineChart dates={daily.map(i => i.date)} unit="Sản phẩm" series={[
        { label: "Nhập kho", color: "#059669", values: daily.map(i => i.importQuantity) },
        { label: "Xuất kho", color: "#e11d48", values: daily.map(i => i.exportQuantity) },
        { label: "Chuyển vào", color: "#0891b2", values: daily.map(i => i.transferInQuantity) },
        { label: "Chuyển ra", color: "#d97706", values: daily.map(i => i.transferOutQuantity) },
        { label: "Điều chỉnh", color: "#7c3aed", values: daily.map(i => i.adjustmentQuantity) },
      ]} />
    </PrintBlock>
    <StockDetailsPrint data={data} />
  </section>;
}

// ============================================================
// PRINT STYLES — A4, độc lập với Tailwind và layout admin
// ============================================================

const PRINT_CSS = `
  #${PRINT_ID} { display: none; }
  @media print {
    @page { size: A4 portrait; margin: 13mm 14mm 15mm; }
    /* Portal là con trực tiếp của body. Chỉ ẩn layout khi portal tồn tại. */
    body:has(> #${PRINT_ID}) > :not(#${PRINT_ID}) { display: none !important; }
    html:has(body > #${PRINT_ID}), body:has(> #${PRINT_ID}) {
      margin: 0 !important; padding: 0 !important; height: auto !important;
      min-height: 0 !important; width: auto !important; overflow: visible !important;
      background: #fff !important;
    }
    #${PRINT_ID} {
      display: block !important; width: 100%; margin: 0; padding: 0;
      color: #0f172a; background: #fff; font: 10pt/1.45 Arial, Helvetica, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    #${PRINT_ID} * { box-sizing: border-box; }
    #${PRINT_ID} .rp-header { border-bottom: 2px solid #2563eb; padding-bottom: 10pt; margin-bottom: 13pt; break-inside: avoid; }
    #${PRINT_ID} .rp-brand { color: #2563eb; font-size: 17pt; font-weight: 800; letter-spacing: -.3pt; }
    #${PRINT_ID} h1 { margin: 5pt 0 8pt; font-size: 18pt; font-weight: 800; line-height: 1.2; }
    #${PRINT_ID} .rp-meta { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4pt 12pt; color: #334155; }
    #${PRINT_ID} .rp-meta dt { font-size: 8pt; color: #64748b; }
    #${PRINT_ID} .rp-meta dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    #${PRINT_ID} .rp-section { margin: 0 0 15pt; }
    #${PRINT_ID} .rp-new-page { break-before: page; page-break-before: always; }
    #${PRINT_ID} h2 { font-size: 14pt; font-weight: 800; color: #1e40af; padding-bottom: 5pt; border-bottom: 1px solid #cbd5e1; margin: 0 0 5pt; break-after: avoid; }
    #${PRINT_ID} h3 { font-size: 11pt; font-weight: 700; color: #1e293b; margin: 0 0 7pt; break-after: avoid; }
    #${PRINT_ID} .rp-block { margin: 12pt 0; break-inside: avoid; page-break-inside: avoid; }
    /* Bảng SKU có thể dài nhiều trang: không giữ cả bảng trên một trang. */
    #${PRINT_ID} .rp-flow-block { break-inside: auto; page-break-inside: auto; }
    #${PRINT_ID} .rp-stock-status { font-size: 8.5pt; font-weight: 700; }
    #${PRINT_ID} .rp-stock-in_stock { color: #047857; }
    #${PRINT_ID} .rp-stock-low_stock { color: #92400e; }
    #${PRINT_ID} .rp-stock-out_of_stock { color: #be123c; }
    #${PRINT_ID} .rp-table { width: 100%; border-collapse: collapse; table-layout: auto; }
    #${PRINT_ID} .rp-stock-table { table-layout: fixed; font-size: 8.5pt; }
    #${PRINT_ID} .rp-table thead { display: table-header-group; }
    #${PRINT_ID} .rp-table tr { break-inside: avoid; }
    #${PRINT_ID} .rp-table th, #${PRINT_ID} .rp-table td { border: .6pt solid #cbd5e1; text-align: left; padding: 4.5pt 7pt; vertical-align: top; overflow-wrap: anywhere; }
    #${PRINT_ID} .rp-stock-table th, #${PRINT_ID} .rp-stock-table td { padding: 4pt; }
    #${PRINT_ID} .rp-table th { background: #eff6ff; font-weight: 700; color: #1e3a8a; }
    #${PRINT_ID} .rp-table tbody tr:nth-child(even) { background: #f8fafc; }
    #${PRINT_ID} .rp-table .rp-number { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    #${PRINT_ID} .rp-stock-table .rp-number { white-space: normal; }
    #${PRINT_ID} .rp-bold { font-weight: 700; }
    #${PRINT_ID} .rp-sku { font-size: 8.5pt; max-width: 145pt; }
    #${PRINT_ID} .rp-note { font-size: 8.5pt; color: #475569; margin: 5pt 0; }
    #${PRINT_ID} .rp-chart { border: .6pt solid #e2e8f0; border-radius: 5pt; padding: 7pt; }
    #${PRINT_ID} .rp-chart svg { display: block; width: 100%; height: auto; }
    #${PRINT_ID} .rp-legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 4pt 12pt; font-size: 8pt; }
    #${PRINT_ID} .rp-legend span { display: inline-flex; align-items: center; gap: 4pt; }
    #${PRINT_ID} .rp-legend i { display: inline-block; width: 13pt; height: 3pt; }
    #${PRINT_ID} .rp-bar-row { margin: 5pt 0 8pt; break-inside: avoid; }
    #${PRINT_ID} .rp-bar-label { display: flex; justify-content: space-between; gap: 10pt; font-size: 9pt; }
    #${PRINT_ID} .rp-track { margin-top: 3pt; height: 5pt; border: .5pt solid #cbd5e1; background: #f1f5f9; border-radius: 3pt; overflow: hidden; }
    #${PRINT_ID} .rp-bar { height: 100%; border-radius: 3pt; }
    #${PRINT_ID} .rp-footer { border-top: 1px solid #cbd5e1; padding-top: 7pt; text-align: right; color: #64748b; font-size: 8pt; break-inside: avoid; }
  }
`;

// ============================================================
// MAIN COMPONENT — chỉ render khi có dữ liệu đúng phạm vi
// ============================================================

export default function ReportPrint({ branchName, filters, order, inventory }: ReportPrintProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // Không bao giờ in dữ liệu của bộ lọc cũ.
  if (!mounted || (!order && !inventory)) return null;
  if ((order && !sameScope(order.filters, filters)) ||
      (inventory && !sameScope(inventory.filters, filters))) return null;

  if (inventory && !Array.isArray(inventory.stockDetails)) return null;

  const reportTitle = order && inventory ? "BÁO CÁO HOẠT ĐỘNG KINH DOANH" : order ? "BÁO CÁO DOANH THU VÀ ĐƠN HÀNG" : "BÁO CÁO TỒN KHO";
  return createPortal(
    <div id={PRINT_ID}>
      <style>{PRINT_CSS}</style>
      <header className="rp-header">
        <div className="rp-brand">SmartHub</div>
        <h1>{reportTitle}</h1>
        <dl className="rp-meta">
          <div><dt>Phạm vi báo cáo</dt><dd>{branchName}</dd></div>
          <div><dt>Kỳ báo cáo (UTC+7)</dt><dd>{day(filters.startDate)} – {day(filters.endDate)}</dd></div>
          <div><dt>Nội dung</dt><dd>{order && inventory ? "Doanh thu, đơn hàng và tồn kho" : order ? "Doanh thu và đơn hàng" : "Tồn kho và giao dịch kho"}</dd></div>
          <div><dt>Nguồn dữ liệu</dt><dd>{order && inventory ? "Order-service, Inventory-service" : order ? "Order-service" : "Inventory-service"}</dd></div>
        </dl>
      </header>
      {order && <OrderPrint data={order} heading="I. DOANH THU VÀ ĐƠN HÀNG" />}
      {inventory && <InventoryPrint data={inventory} heading={`${order ? "II" : "I"}. TỒN KHO VÀ GIAO DỊCH KHO`} newPage={Boolean(order)} />}
      <footer className="rp-footer">SmartHub — Hệ thống quản lý bán lẻ</footer>
    </div>,
    document.body,
  );
}
