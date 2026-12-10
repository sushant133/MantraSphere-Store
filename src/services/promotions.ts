import "server-only";
import { cache } from "react";
import { connectDB } from "@/lib/db";
import { Promotion, FlashSale, Banner, BANNER_SORT } from "@/models/marketing";
import type { PricingPromotion, PricingFlashItem } from "@/lib/pricing";

/** Public visibility rule — the ONLY place this is defined. */
export function liveFilter(now = new Date()) {
  return { approvalStatus: "approved" as const, isPublished: true, startsAt: { $lte: now }, endsAt: { $gt: now } };
}

const ids = (arr: unknown[] | undefined) => (arr ?? []).map((x) => String(x));

export const getLivePromotions = cache(async () => {
  await connectDB();
  const docs = await Promotion.find(liveFilter()).sort({ priority: -1 }).lean();
  return JSON.parse(JSON.stringify(docs)) as (typeof docs[number] & { _id: string })[];
});

/** Promotions usable by the pricing engine. Coupon-locked promotions only apply when that code is entered. */
export async function getPricingPromotions(enteredCode?: string | null): Promise<PricingPromotion[]> {
  const promos = await getLivePromotions();
  const code = enteredCode?.trim().toUpperCase();
  return promos
    .filter((p) => !p.couponCode || (code && p.couponCode === code))
    .map((p) => ({
      id: String(p._id),
      name: p.name,
      discountType: p.discountType,
      discountValue: p.discountValue ?? 0,
      valueType: (p.valueType as "percentage" | "fixed") ?? "percentage",
      scope: p.scope ?? "all",
      products: ids(p.products),
      categories: ids(p.categories),
      brands: ids(p.brands),
      bundleProducts: ids(p.bundleProducts),
      minOrderAmount: p.minOrderAmount ?? 0,
      maxDiscount: p.maxDiscount ?? null,
      priority: p.priority ?? 0,
      combinableWithCoupons: !!p.combinableWithCoupons,
    }));
}

export const getLiveFlashSales = cache(async () => {
  await connectDB();
  const docs = await FlashSale.find(liveFilter()).sort({ endsAt: 1 }).lean();
  return JSON.parse(JSON.stringify(docs)) as (typeof docs[number] & { _id: string })[];
});

/** Map productId → flash item (first live sale wins). */
export async function getFlashItemMap(): Promise<Map<string, PricingFlashItem & { perCustomerLimit: number; endsAt: string }>> {
  const sales = await getLiveFlashSales();
  const map = new Map<string, PricingFlashItem & { perCustomerLimit: number; endsAt: string }>();
  for (const s of sales) {
    for (const it of s.items ?? []) {
      const pid = String(it.product);
      if (map.has(pid)) continue;
      map.set(pid, {
        flashSaleId: String(s._id),
        flashSaleName: s.name,
        productId: pid,
        salePrice: it.salePrice,
        remaining: it.remaining,
        perCustomerLimit: it.perCustomerLimit ?? 0,
        endsAt: String(s.endsAt),
      });
    }
  }
  return map;
}

export const getLiveBanners = cache(async (position?: string) => {
  await connectDB();
  const now = new Date();
  const docs = await Banner.find({
    isPublished: true,
    ...(position ? { position: position as "hero" } : {}),
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gt: now } }] },
    ],
  })
    .sort(BANNER_SORT)
    .lean();
  return JSON.parse(JSON.stringify(docs)) as (typeof docs[number] & { _id: string })[];
});
