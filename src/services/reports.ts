import "server-only";
import { connectDB } from "@/lib/db";
import { Order, Payment } from "@/models/order";
import { Product } from "@/models/catalog";
import { User } from "@/models/user";
import { Coupon } from "@/models/marketing";
import type { ExportColumn } from "@/lib/export";
import { SALE_STATUSES } from "./analytics";

export const REPORT_KINDS = [
  ["sales", "Sales (daily / weekly / monthly / yearly)"],
  ["orders", "Orders"],
  ["products", "Product performance"],
  ["inventory", "Inventory & stock value"],
  ["customers", "Customers"],
  ["payments", "Payments"],
  ["discounts", "Discounts"],
  ["campaigns", "Festival & campaign performance"],
  ["coupons", "Coupons"],
  ["profit", "Profit & loss"],
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number][0];

export type Report = { title: string; columns: ExportColumn[]; rows: Record<string, unknown>[]; notes?: string[]; totals?: Record<string, unknown> };

const r2 = (n: number) => Math.round((n ?? 0) * 100) / 100;

export async function buildReport(kind: ReportKind, start: Date, end: Date, group: "day" | "week" | "month" | "year" = "day"): Promise<Report> {
  await connectDB();
  const range = { createdAt: { $gte: start, $lte: end } };
  switch (kind) {
    case "sales": {
      const fmt = { day: "%Y-%m-%d", week: "%G-W%V", month: "%Y-%m", year: "%Y" }[group];
      const rows = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        {
          $group: {
            _id: { $dateToString: { format: fmt, date: "$createdAt", timezone: "+05:45" } },
            orders: { $sum: 1 },
            gross: { $sum: "$subtotal" },
            discounts: { $sum: { $add: ["$productDiscount", "$cartDiscount", "$couponDiscount"] } },
            shipping: { $sum: "$shippingFee" },
            tax: { $sum: "$taxAmount" },
            net: { $sum: "$total" },
          },
        },
        { $sort: { _id: 1 } },
      ]);
      const data = rows.map((r) => ({ period: r._id, orders: r.orders, gross: r2(r.gross), discounts: r2(r.discounts), shipping: r2(r.shipping), tax: r2(r.tax), net: r2(r.net) }));
      return {
        title: `Sales report (${group})`,
        columns: [
          { header: "Period", key: "period", width: 14 },
          { header: "Orders", key: "orders", width: 10 },
          { header: "Gross (MRP)", key: "gross" },
          { header: "Discounts", key: "discounts" },
          { header: "Shipping", key: "shipping" },
          { header: "VAT", key: "tax" },
          { header: "Net revenue", key: "net" },
        ],
        rows: data,
        totals: { period: "Total", orders: sum(data, "orders"), gross: sum(data, "gross"), discounts: sum(data, "discounts"), shipping: sum(data, "shipping"), tax: sum(data, "tax"), net: sum(data, "net") },
        notes: ["Excludes cancelled, rejected and returned orders."],
      };
    }
    case "orders": {
      const orders = await Order.find(range).sort({ createdAt: -1 }).limit(5000).lean();
      return {
        title: "Orders report",
        columns: [
          { header: "Order no.", key: "orderNumber", width: 14 },
          { header: "Date", key: "date", width: 16 },
          { header: "Customer", key: "customer" },
          { header: "Phone", key: "phone", width: 13 },
          { header: "District", key: "district", width: 13 },
          { header: "Items", key: "items", width: 8 },
          { header: "Total", key: "total", width: 12 },
          { header: "Payment", key: "payment", width: 12 },
          { header: "Pay status", key: "paymentStatus", width: 12 },
          { header: "Status", key: "status", width: 13 },
        ],
        rows: orders.map((o) => ({
          orderNumber: o.orderNumber,
          date: o.createdAt,
          customer: o.customer?.name,
          phone: o.customer?.phone,
          district: o.shippingAddress?.district,
          items: o.items.reduce((s, i) => s + i.quantity, 0),
          total: o.total,
          payment: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          status: o.status,
        })),
      };
    }
    case "products": {
      const rows = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        { $unwind: "$items" },
        { $group: { _id: "$items.product", name: { $first: "$items.name" }, sku: { $first: "$items.sku" }, qty: { $sum: "$items.quantity" }, revenue: { $sum: "$items.lineTotal" }, orders: { $sum: 1 } } },
        { $sort: { revenue: -1 } },
        { $limit: 2000 },
      ]);
      return {
        title: "Product performance",
        columns: [
          { header: "Product", key: "name", width: 34 },
          { header: "SKU", key: "sku", width: 14 },
          { header: "Orders", key: "orders", width: 10 },
          { header: "Units sold", key: "qty", width: 10 },
          { header: "Revenue", key: "revenue" },
        ],
        rows: rows.map((r) => ({ name: r.name, sku: r.sku, orders: r.orders, qty: r.qty, revenue: r2(r.revenue) })),
      };
    }
    case "inventory": {
      const ps = await Product.find({}).select("name sku stock hasVariants variants lowStockThreshold costPrice sellingPrice").populate<{ category: { name: string } | null }>("category", "name").lean();
      const rows = ps.map((p) => {
        const stock = p.hasVariants ? p.variants.reduce((s, v) => s + v.stock, 0) : p.stock;
        return {
          name: p.name,
          sku: p.sku,
          category: p.category?.name,
          stock,
          status: stock <= 0 ? "Out of stock" : stock <= (p.lowStockThreshold ?? 5) ? "Low" : "OK",
          cost: p.costPrice ?? "",
          costValue: p.costPrice != null ? r2(p.costPrice * stock) : "",
          retailValue: r2(p.sellingPrice * stock),
        };
      });
      return {
        title: "Inventory & stock valuation",
        columns: [
          { header: "Product", key: "name", width: 34 },
          { header: "SKU", key: "sku", width: 14 },
          { header: "Category", key: "category" },
          { header: "Stock", key: "stock", width: 9 },
          { header: "Status", key: "status", width: 12 },
          { header: "Unit cost", key: "cost", width: 11 },
          { header: "Cost value", key: "costValue" },
          { header: "Retail value", key: "retailValue" },
        ],
        rows,
        notes: ["Stock is a current snapshot (date range does not apply).", "Cost value is shown only where a cost price has been recorded."],
      };
    }
    case "customers": {
      const rows = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        { $group: { _id: { $ifNull: ["$user", "$customer.phone"] }, name: { $first: "$customer.name" }, phone: { $first: "$customer.phone" }, email: { $first: "$customer.email" }, registered: { $max: { $cond: [{ $ifNull: ["$user", false] }, 1, 0] } }, orders: { $sum: 1 }, spent: { $sum: "$total" }, last: { $max: "$createdAt" } } },
        { $sort: { spent: -1 } },
        { $limit: 5000 },
      ]);
      const newCustomers = await User.countDocuments({ kind: "customer", ...range });
      return {
        title: "Customer report",
        columns: [
          { header: "Customer", key: "name" },
          { header: "Phone", key: "phone", width: 13 },
          { header: "Email", key: "email", width: 24 },
          { header: "Type", key: "type", width: 10 },
          { header: "Orders", key: "orders", width: 9 },
          { header: "Spent", key: "spent" },
          { header: "Last order", key: "last", width: 16 },
        ],
        rows: rows.map((r) => ({ name: r.name, phone: r.phone, email: r.email, type: r.registered ? "Registered" : "Guest", orders: r.orders, spent: r2(r.spent), last: r.last })),
        notes: [`${newCustomers} new registered customer(s) in this period.`],
      };
    }
    case "payments": {
      const ps = await Payment.find(range).sort({ createdAt: -1 }).limit(5000).populate<{ order: { orderNumber: string } | null }>("order", "orderNumber").lean();
      const rows = ps.map((p) => ({ date: p.createdAt, order: p.order?.orderNumber, method: p.method, amount: p.amount, status: p.status, ref: p.gatewayTransactionId ?? p.bankReference ?? p.gatewayRef ?? "", refunded: (p.refunds ?? []).reduce((s, x) => s + (x.amount ?? 0), 0) }));
      return {
        title: "Payment transactions",
        columns: [
          { header: "Date", key: "date", width: 16 },
          { header: "Order", key: "order", width: 14 },
          { header: "Method", key: "method", width: 12 },
          { header: "Amount", key: "amount", width: 12 },
          { header: "Status", key: "status", width: 12 },
          { header: "Reference", key: "ref", width: 24 },
          { header: "Refunded", key: "refunded", width: 11 },
        ],
        rows,
        totals: { date: "Completed total", amount: r2(rows.filter((r) => r.status === "completed").reduce((s, r) => s + r.amount, 0)) },
      };
    }
    case "discounts": {
      const rows = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+05:45" } }, orders: { $sum: 1 }, product: { $sum: "$productDiscount" }, cart: { $sum: "$cartDiscount" }, coupon: { $sum: "$couponDiscount" } } },
        { $sort: { _id: 1 } },
      ]);
      const data = rows.map((r) => ({ date: r._id, orders: r.orders, product: r2(r.product), cart: r2(r.cart), coupon: r2(r.coupon), total: r2(r.product + r.cart + r.coupon) }));
      return {
        title: "Discount report",
        columns: [
          { header: "Date", key: "date", width: 13 },
          { header: "Orders", key: "orders", width: 9 },
          { header: "Offer / flash discounts", key: "product" },
          { header: "Cart offers", key: "cart" },
          { header: "Coupons", key: "coupon" },
          { header: "Total discount", key: "total" },
        ],
        rows: data,
        totals: { date: "Total", orders: sum(data, "orders"), product: sum(data, "product"), cart: sum(data, "cart"), coupon: sum(data, "coupon"), total: sum(data, "total") },
      };
    }
    case "campaigns": {
      const rows = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        { $unwind: "$items" },
        { $match: { $or: [{ "items.promotion": { $ne: null } }, { "items.flashSale": { $ne: null } }] } },
        { $group: { _id: { $ifNull: ["$items.promotion", "$items.flashSale"] }, name: { $first: "$items.discountLabel" }, orders: { $addToSet: "$_id" }, units: { $sum: "$items.quantity" }, revenue: { $sum: "$items.lineTotal" }, discount: { $sum: { $multiply: [{ $subtract: ["$items.unitPrice", "$items.finalUnitPrice"] }, "$items.quantity"] } } } },
        { $project: { name: 1, orders: { $size: "$orders" }, units: 1, revenue: 1, discount: 1 } },
        { $sort: { revenue: -1 } },
      ]);
      const cart = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        { $unwind: "$appliedPromotions" },
        { $group: { _id: "$appliedPromotions.promotion", name: { $first: "$appliedPromotions.name" }, orders: { $sum: 1 }, discount: { $sum: "$appliedPromotions.amount" }, revenue: { $sum: "$total" } } },
      ]);
      const merged = new Map<string, Record<string, unknown>>();
      for (const r of rows) merged.set(String(r._id), { name: r.name, orders: r.orders, units: r.units, revenue: r2(r.revenue), discount: r2(r.discount) });
      for (const r of cart) if (!merged.has(String(r._id))) merged.set(String(r._id), { name: r.name, orders: r.orders, units: "", revenue: r2(r.revenue), discount: r2(r.discount) });
      return {
        title: "Festival & campaign performance",
        columns: [
          { header: "Campaign", key: "name", width: 30 },
          { header: "Orders", key: "orders", width: 9 },
          { header: "Units sold", key: "units", width: 10 },
          { header: "Campaign revenue", key: "revenue" },
          { header: "Discount given", key: "discount" },
        ],
        rows: [...merged.values()],
        notes: ["Revenue for product-level campaigns counts only the discounted line items; cart-level campaigns count the whole order."],
      };
    }
    case "coupons": {
      const used = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES, "coupon.code": { $ne: null } } },
        { $group: { _id: "$coupon.code", uses: { $sum: 1 }, discount: { $sum: "$couponDiscount" }, revenue: { $sum: "$total" } } },
      ]);
      const coupons = await Coupon.find().lean();
      const map = new Map(used.map((u) => [u._id as string, u]));
      return {
        title: "Coupon report",
        columns: [
          { header: "Code", key: "code", width: 14 },
          { header: "Type", key: "type", width: 12 },
          { header: "Value", key: "value", width: 9 },
          { header: "Active", key: "active", width: 8 },
          { header: "Uses (period)", key: "uses", width: 11 },
          { header: "All-time uses", key: "used", width: 11 },
          { header: "Limit", key: "limit", width: 8 },
          { header: "Discount (period)", key: "discount" },
          { header: "Revenue (period)", key: "revenue" },
        ],
        rows: coupons.map((c) => ({ code: c.code, type: c.type, value: c.value, active: c.isActive ? "Yes" : "No", uses: map.get(c.code)?.uses ?? 0, used: c.usedCount, limit: c.usageLimit ?? "∞", discount: r2(map.get(c.code)?.discount ?? 0), revenue: r2(map.get(c.code)?.revenue ?? 0) })),
      };
    }
    case "profit": {
      const rows = await Order.aggregate([
        { $match: { ...range, status: SALE_STATUSES } },
        { $unwind: "$items" },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "+05:45" } },
            revenue: { $sum: "$items.lineTotal" },
            costedRevenue: { $sum: { $cond: [{ $gt: ["$items.costPrice", null] }, "$items.lineTotal", 0] } },
            cogs: { $sum: { $cond: [{ $gt: ["$items.costPrice", null] }, { $multiply: ["$items.costPrice", "$items.quantity"] }, 0] } },
            uncosted: { $sum: { $cond: [{ $gt: ["$items.costPrice", null] }, 0, 1] } },
          },
        },
        { $sort: { _id: 1 } },
      ]);
      const data = rows.map((r) => ({ month: r._id, revenue: r2(r.revenue), costedRevenue: r2(r.costedRevenue), cogs: r2(r.cogs), gross: r2(r.costedRevenue - r.cogs), margin: r.costedRevenue ? `${((1 - r.cogs / r.costedRevenue) * 100).toFixed(1)}%` : "—", uncosted: r.uncosted }));
      const anyUncosted = data.some((d) => d.uncosted > 0);
      return {
        title: "Profit & loss (gross margin on product sales)",
        columns: [
          { header: "Month", key: "month", width: 10 },
          { header: "Product revenue", key: "revenue" },
          { header: "Revenue with known cost", key: "costedRevenue" },
          { header: "Cost of goods", key: "cogs" },
          { header: "Gross profit", key: "gross" },
          { header: "Margin", key: "margin", width: 9 },
          { header: "Lines missing cost", key: "uncosted", width: 12 },
        ],
        rows: data,
        notes: [
          "Profit is calculated ONLY for order lines where a cost price was recorded at the time of sale.",
          ...(anyUncosted ? ["Some sold items have no cost price — add cost prices (or record purchases) for complete figures."] : []),
          "Operating expenses (rent, salaries, marketing) are not tracked in the system, so net profit is not shown.",
        ],
      };
    }
  }
}

function sum(rows: Record<string, unknown>[], key: string) {
  return r2(rows.reduce((s, r) => s + (Number(r[key]) || 0), 0));
}
