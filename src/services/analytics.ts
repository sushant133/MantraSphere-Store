import "server-only";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/order";
import { Product } from "@/models/catalog";
import { User } from "@/models/user";
import { AuditLog } from "@/models/system";
import { liveFilter } from "./promotions";
import { Promotion, FlashSale } from "@/models/marketing";

export const NPT_OFFSET_MS = (5 * 60 + 45) * 60_000;

/** Start of the day in Nepal time, as a UTC Date. */
function nptDayStart(d: Date) {
  const shifted = new Date(d.getTime() + NPT_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - NPT_OFFSET_MS);
}

export const RANGE_PRESETS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 Days"],
  ["30d", "Last 30 Days"],
  ["month", "This Month"],
  ["year", "This Year"],
  ["custom", "Custom Range"],
] as const;

export function resolveRange(preset?: string, from?: string, to?: string): { start: Date; end: Date; label: string; preset: string } {
  const now = new Date();
  const today = nptDayStart(now);
  const day = 86400_000;
  switch (preset) {
    case "today":
      return { start: today, end: now, label: "Today", preset };
    case "yesterday":
      return { start: new Date(today.getTime() - day), end: today, label: "Yesterday", preset };
    case "7d":
      return { start: new Date(today.getTime() - 6 * day), end: now, label: "Last 7 days", preset };
    case "month": {
      const s = new Date(now.getTime() + NPT_OFFSET_MS);
      s.setUTCDate(1);
      s.setUTCHours(0, 0, 0, 0);
      return { start: new Date(s.getTime() - NPT_OFFSET_MS), end: now, label: "This month", preset };
    }
    case "year": {
      const s = new Date(now.getTime() + NPT_OFFSET_MS);
      s.setUTCMonth(0, 1);
      s.setUTCHours(0, 0, 0, 0);
      return { start: new Date(s.getTime() - NPT_OFFSET_MS), end: now, label: "This year", preset };
    }
    case "custom": {
      const f = from ? new Date(`${from}T00:00:00+05:45`) : null;
      const t = to ? new Date(`${to}T23:59:59+05:45`) : null;
      if (f && t && !Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && f <= t) return { start: f, end: t, label: `${from} → ${to}`, preset };
      break;
    }
  }
  return { start: new Date(today.getTime() - 29 * day), end: now, label: "Last 30 days", preset: "30d" };
}

/** Orders that count as sales (excludes cancelled/rejected/returned). */
export const SALE_STATUSES = { $nin: ["cancelled", "rejected", "returned"] };

export async function dashboardOverview(start: Date, end: Date) {
  await connectDB();
  const now = new Date();
  const todayStart = nptDayStart(now);
  const monthStart = resolveRange("month").start;
  const inRange = { createdAt: { $gte: start, $lte: end } };

  const [rangeAgg, statusAgg, today, month, products, customers, admins, lowStock, activeOffers, activeFlash] = await Promise.all([
    Order.aggregate([{ $match: { ...inRange, status: SALE_STATUSES } }, { $group: { _id: null, revenue: { $sum: "$total" }, orders: { $sum: 1 }, discounts: { $sum: { $add: ["$productDiscount", "$cartDiscount", "$couponDiscount"] } } } }]),
    Order.aggregate([{ $match: inRange }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: todayStart }, status: SALE_STATUSES } }, { $group: { _id: null, revenue: { $sum: "$total" }, n: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: monthStart }, status: SALE_STATUSES } }, { $group: { _id: null, revenue: { $sum: "$total" } } }]),
    Product.countDocuments({}),
    User.countDocuments({ kind: "customer" }),
    User.countDocuments({ kind: "admin" }),
    Product.countDocuments({ isActive: true, $expr: { $lte: ["$stock", "$lowStockThreshold"] }, hasVariants: { $ne: true } }),
    Promotion.countDocuments(liveFilter()),
    FlashSale.countDocuments(liveFilter()),
  ]);
  const byStatus = Object.fromEntries(statusAgg.map((s) => [s._id, s.n])) as Record<string, number>;
  return {
    revenue: rangeAgg[0]?.revenue ?? 0,
    orders: rangeAgg[0]?.orders ?? 0,
    discounts: rangeAgg[0]?.discounts ?? 0,
    byStatus,
    todaySales: today[0]?.revenue ?? 0,
    todayOrders: today[0]?.n ?? 0,
    monthRevenue: month[0]?.revenue ?? 0,
    products,
    customers,
    admins,
    lowStock,
    activeOffers,
    activeFlash,
  };
}

/** Daily revenue & order counts in Nepal time, with zero-filled gaps. */
export async function salesSeries(start: Date, end: Date) {
  await connectDB();
  const rows = await Order.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end }, status: SALE_STATUSES } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+05:45" } }, revenue: { $sum: "$total" }, orders: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  const map = new Map(rows.map((r) => [r._id as string, r]));
  const out: { date: string; revenue: number; orders: number }[] = [];
  const days = Math.min(400, Math.ceil((end.getTime() - start.getTime()) / 86400_000) + 1);
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + NPT_OFFSET_MS + i * 86400_000).toISOString().slice(0, 10);
    const r = map.get(d);
    out.push({ date: d, revenue: Math.round(r?.revenue ?? 0), orders: r?.orders ?? 0 });
  }
  return out;
}

export async function topProducts(start: Date, end: Date, limit = 8) {
  await connectDB();
  return Order.aggregate<{ _id: unknown; name: string; qty: number; revenue: number }>([
    { $match: { createdAt: { $gte: start, $lte: end }, status: SALE_STATUSES } },
    { $unwind: "$items" },
    { $group: { _id: "$items.product", name: { $first: "$items.name" }, qty: { $sum: "$items.quantity" }, revenue: { $sum: "$items.lineTotal" } } },
    { $sort: { qty: -1 } },
    { $limit: limit },
  ]);
}

export async function promotionPerformance(start: Date, end: Date, limit = 10) {
  await connectDB();
  return Order.aggregate<{ _id: unknown; name: string; orders: number; discount: number; revenue: number }>([
    { $match: { createdAt: { $gte: start, $lte: end }, status: SALE_STATUSES, "appliedPromotions.0": { $exists: true } } },
    { $unwind: "$appliedPromotions" },
    { $group: { _id: "$appliedPromotions.promotion", name: { $first: "$appliedPromotions.name" }, orders: { $sum: 1 }, discount: { $sum: "$appliedPromotions.amount" }, revenue: { $sum: "$total" } } },
    { $sort: { revenue: -1 } },
    { $limit: limit },
  ]);
}

export async function recentActivity(limit = 8) {
  await connectDB();
  return AuditLog.find({}).sort({ createdAt: -1 }).limit(limit).lean();
}
