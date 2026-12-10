import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Cart } from "@/models/customer";
import { Product } from "@/models/catalog";
import { Coupon } from "@/models/marketing";
import { Order } from "@/models/order";
import { ShippingZone } from "@/models/system";
import { getCustomer } from "@/lib/auth/session";
import { calculateCart, type CartTotals, type CouponInput } from "@/lib/pricing";
import { effectiveBasePrice, productImageResolver } from "./catalog";
import { getPricingPromotions, getFlashItemMap } from "./promotions";
import { getSettings } from "./settings";

export const GUEST_CART_COOKIE = "ms_cart";

type CartOwner = { user?: string; guestId?: string };

export async function currentCartOwner(create = false): Promise<CartOwner | null> {
  const customer = await getCustomer();
  if (customer) return { user: customer.id };
  const jar = await cookies();
  let guestId = jar.get(GUEST_CART_COOKIE)?.value;
  if (!guestId || !/^[A-Za-z0-9_-]{20,64}$/.test(guestId)) {
    if (!create) return null;
    guestId = crypto.randomBytes(24).toString("base64url");
    jar.set(GUEST_CART_COOKIE, guestId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return { guestId };
}

export async function getCartDoc(create = false) {
  await connectDB();
  const owner = await currentCartOwner(create);
  if (!owner) return null;
  const filter = owner.user ? { user: owner.user } : { guestId: owner.guestId };
  let cart = await Cart.findOne(filter);
  if (!cart && create) cart = await Cart.create({ ...filter, items: [] });
  return cart;
}

/** Merge a guest cart into the user's cart after login/registration. */
export async function mergeGuestCart(userId: string) {
  await connectDB();
  const jar = await cookies();
  const guestId = jar.get(GUEST_CART_COOKIE)?.value;
  if (!guestId) return;
  const guest = await Cart.findOne({ guestId });
  if (guest && guest.items.length) {
    const userCart = (await Cart.findOne({ user: userId })) ?? new Cart({ user: userId, items: [] });
    for (const it of guest.items) {
      const existing = userCart.items.find(
        (x) => String(x.product) === String(it.product) && String(x.variantId ?? "") === String(it.variantId ?? ""),
      );
      if (existing) existing.quantity = Math.min(99, existing.quantity + it.quantity);
      else userCart.items.push({ product: it.product, variantId: it.variantId, quantity: it.quantity });
    }
    await userCart.save();
    await guest.deleteOne();
  }
  jar.delete(GUEST_CART_COOKIE);
}

/* ------------------------------ Shipping fee ------------------------------ */

export async function shippingFeeFor(province?: string | null, district?: string | null) {
  const settings = await getSettings();
  const fallback = { fee: settings.shipping?.defaultFee ?? 150, freeAbove: settings.shipping?.freeShippingAbove ?? 0, zone: null as string | null, eta: settings.shipping?.estimatedDays ?? undefined };
  if (!province) return fallback;
  await connectDB();
  const zones = await ShippingZone.find({ isActive: true }).sort({ priority: -1 }).lean();
  const match = zones.find(
    (z) =>
      (!z.provinces?.length || z.provinces.includes(province)) &&
      (!z.districts?.length || (district && z.districts.includes(district))),
  );
  if (!match) return fallback;
  return { fee: match.fee, freeAbove: match.freeAbove ?? fallback.freeAbove, zone: match.name, eta: match.estimatedDays ?? fallback.eta };
}

/* -------------------------------- Coupons --------------------------------- */

export type CouponCheck = { coupon: CouponInput | null; error?: string };

export async function validateCoupon(
  code: string | null | undefined,
  who: { userId?: string; email?: string; phone?: string },
): Promise<CouponCheck> {
  if (!code) return { coupon: null };
  await connectDB();
  const c = await Coupon.findOne({ code: code.trim().toUpperCase() }).lean();
  const now = new Date();
  if (!c || !c.isActive) {
    // Might be a coupon-locked promotion code — handled by the promotion engine.
    return { coupon: null, error: "Invalid coupon code." };
  }
  if (c.startsAt && c.startsAt > now) return { coupon: null, error: "This coupon is not active yet." };
  if (c.endsAt && c.endsAt < now) return { coupon: null, error: "This coupon has expired." };
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return { coupon: null, error: "This coupon has reached its usage limit." };

  const identity: Record<string, unknown>[] = [];
  if (who.userId) identity.push({ user: new mongoose.Types.ObjectId(who.userId) });
  if (who.email) identity.push({ "customer.email": who.email.toLowerCase() });
  if (who.phone) identity.push({ "customer.phone": who.phone });

  if (c.category === "customer_specific" || (c.customers?.length ?? 0) > 0) {
    if (!who.userId || !c.customers?.some((id) => String(id) === who.userId))
      return { coupon: null, error: "This coupon is not available for your account." };
  }
  if (c.category === "first_order") {
    if (!identity.length) return { coupon: null, error: "Log in or enter your contact details to use this coupon." };
    const prior = await Order.countDocuments({ $or: identity, status: { $nin: ["cancelled", "rejected"] } });
    if (prior > 0) return { coupon: null, error: "This coupon is only valid on your first order." };
  }
  if (c.perCustomerLimit && identity.length) {
    const used = await Order.countDocuments({ $or: identity, "coupon.id": c._id, status: { $nin: ["cancelled", "rejected"] } });
    if (used >= c.perCustomerLimit) return { coupon: null, error: "You have already used this coupon." };
  }
  return {
    coupon: {
      id: String(c._id),
      code: c.code,
      type: c.type,
      value: c.value ?? 0,
      minOrderValue: c.minOrderValue ?? 0,
      maxDiscount: c.maxDiscount ?? null,
      products: (c.products ?? []).map(String),
      categories: (c.categories ?? []).map(String),
      combinableWithPromotions: !!c.combinableWithPromotions,
    },
  };
}

/* -------------------------------- Cart view -------------------------------- */

export type CartLineView = {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  slug: string;
  image?: string;
  variantLabel?: string;
  sku: string;
  quantity: number;
  available: number;
  unitPrice: number;
  finalUnitPrice: number;
  lineTotal: number;
  label?: string;
  promotionId?: string;
  flashSaleId?: string;
  categoryId: string;
  brandId?: string;
  costPrice?: number;
};

export type CartView = {
  lines: CartLineView[];
  totals: CartTotals;
  couponCode?: string;
  couponError?: string;
  issues: string[];
  shippingZone?: string | null;
  eta?: string;
  count: number;
};

export async function buildCartView(opts: {
  couponCode?: string | null;
  province?: string | null;
  district?: string | null;
  who?: { userId?: string; email?: string; phone?: string };
  persistAdjustments?: boolean;
}): Promise<CartView> {
  await connectDB();
  const cart = await getCartDoc(false);
  const settings = await getSettings();
  const issues: string[] = [];
  const couponCode = opts.couponCode !== undefined ? opts.couponCode : cart?.couponCode;

  const items = cart?.items ?? [];
  const products = items.length
    ? await Product.find({ _id: { $in: items.map((i) => i.product) } }).lean()
    : [];
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const [promos, flashMap, productImage] = await Promise.all([getPricingPromotions(couponCode), getFlashItemMap(), productImageResolver()]);

  const raw: (Omit<CartLineView, "unitPrice" | "finalUnitPrice" | "lineTotal"> & { basePrice: number; categoryPath: string[] })[] = [];
  let changed = false;
  for (const it of items) {
    const p = byId.get(String(it.product));
    if (!p || p.status !== "published" || !p.isActive) {
      issues.push("An item in your cart is no longer available and was removed.");
      changed = true;
      continue;
    }
    let available = p.stock;
    let variantLabel: string | undefined;
    let variantPrice: number | null | undefined;
    let sku = p.sku;
    if (p.hasVariants) {
      const v = p.variants.find((x) => String(x._id) === String(it.variantId));
      if (!v || v.isActive === false) {
        issues.push(`The selected option for "${p.name}" is no longer available.`);
        changed = true;
        continue;
      }
      available = v.stock;
      variantLabel = [v.color, v.size].filter(Boolean).join(" / ");
      variantPrice = v.price;
      sku = v.sku;
    }
    let quantity = it.quantity;
    if (available <= 0) {
      issues.push(`"${p.name}" is out of stock and was removed from your cart.`);
      changed = true;
      continue;
    }
    if (quantity > available) {
      issues.push(`Only ${available} unit(s) of "${p.name}" are available. Quantity updated.`);
      quantity = available;
      it.quantity = available;
      changed = true;
    }
    raw.push({
      key: `${p._id}:${it.variantId ?? ""}`,
      productId: String(p._id),
      variantId: it.variantId ? String(it.variantId) : undefined,
      name: p.name,
      slug: p.slug,
      image: productImage(p),
      variantLabel,
      sku,
      quantity,
      available,
      basePrice: effectiveBasePrice(p, variantPrice),
      categoryPath: (p.categoryPath ?? []).map(String),
      categoryId: String(p.category),
      brandId: p.brand ? String(p.brand) : undefined,
      costPrice: p.costPrice ?? undefined,
    });
  }
  if (cart && changed && opts.persistAdjustments !== false) {
    cart.items = cart.items.filter((it) => raw.some((r) => r.productId === String(it.product) && (r.variantId ?? "") === String(it.variantId ?? ""))) as typeof cart.items;
    await cart.save();
  }

  // Validate the coupon (a code may instead unlock a coupon-locked promotion).
  let couponError: string | undefined;
  let coupon: CouponInput | null = null;
  if (couponCode) {
    const promoUnlocked = await promoCodeExists(couponCode);
    const res = await validateCoupon(couponCode, opts.who ?? {});
    coupon = res.coupon;
    if (!coupon && !promoUnlocked) couponError = res.error;
  }

  const ship = await shippingFeeFor(opts.province, opts.district);
  const tax = settings.tax ?? {};
  const totals = calculateCart({
    lines: raw.map((l) => ({
      key: l.key,
      quantity: l.quantity,
      product: { id: l.productId, categoryPath: l.categoryPath, brand: l.brandId, basePrice: l.basePrice },
      flash: flashMap.get(l.productId) ?? null,
    })),
    promotions: promos,
    coupon,
    shippingFee: ship.fee,
    freeShippingAbove: ship.freeAbove,
    allowCouponWithPromotions: !!settings.promotions?.allowCouponWithPromotions,
    tax: { enabled: !!(tax.vatRegistered && tax.vatEnabled), rate: tax.vatRate ?? 13, inclusive: tax.pricesIncludeTax !== false },
  });
  if (coupon && !totals.couponApplied && totals.couponMessage) couponError = totals.couponMessage;

  const lines: CartLineView[] = raw.map((l, i) => {
    const t = totals.lines[i];
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { basePrice, categoryPath, ...rest } = l;
    return { ...rest, unitPrice: t.unitPrice, finalUnitPrice: t.finalUnitPrice, lineTotal: t.lineTotal, label: t.label, promotionId: t.promotionId, flashSaleId: t.flashSaleId };
  });

  return {
    lines,
    totals,
    couponCode: couponCode ?? undefined,
    couponError,
    issues,
    shippingZone: ship.zone,
    eta: ship.eta,
    count: lines.reduce((s, l) => s + l.quantity, 0),
  };
}

async function promoCodeExists(code: string) {
  const promos = await getPricingPromotions(code);
  const plain = await getPricingPromotions(null);
  return promos.length > plain.length;
}

export async function cartCount(): Promise<number> {
  const cart = await getCartDoc(false);
  return cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
}
