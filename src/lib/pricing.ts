/**
 * Pricing engine — pure functions, no DB access, fully unit tested.
 *
 * Discount priority rules (documented for the business):
 *  1. Product level — exactly ONE of these applies per item (never stacked):
 *       a. An active Flash Sale price (always wins while stock remains).
 *       b. Otherwise the percentage/fixed promotion with the highest `priority`;
 *          ties go to whichever gives the customer the lower price.
 *  2. Cart level — exactly ONE of: best cart-wide promotion, BOGO, or bundle
 *     (whichever yields the largest saving). BOGO/bundle ignore items already
 *     discounted at product level.
 *  3. Coupon — only if no promotion was applied, OR the store allows combining
 *     AND the coupon AND every applied promotion are marked combinable.
 *  4. Free delivery — from a free-delivery promotion, free-shipping coupon or the
 *     zone/store free-shipping threshold.
 *  5. VAT — only when the business is VAT-registered and VAT is enabled.
 */

import { roundMoney as r } from "./format";

export type PricingProduct = {
  id: string;
  categoryPath: string[];
  brand?: string | null;
  basePrice: number; // effective selling price (variant/discount price already resolved)
};

export type PricingPromotion = {
  id: string;
  name: string;
  discountType: "percentage" | "fixed" | "bogo" | "free_delivery" | "cart" | "bundle";
  discountValue: number;
  /** For cart & bundle promotions: whether discountValue is a % or a fixed NPR amount. */
  valueType?: "percentage" | "fixed";
  scope: "all" | "products" | "categories" | "brands";
  products: string[];
  categories: string[];
  brands: string[];
  bundleProducts: string[];
  minOrderAmount: number;
  maxDiscount?: number | null;
  priority: number;
  combinableWithCoupons: boolean;
};

export type PricingFlashItem = {
  flashSaleId: string;
  flashSaleName: string;
  productId: string;
  salePrice: number;
  remaining: number;
};

export type ProductPrice = {
  basePrice: number;
  finalPrice: number;
  discount: number;
  promotionId?: string;
  flashSaleId?: string;
  label?: string;
};

export function promotionMatchesProduct(p: PricingPromotion, product: PricingProduct): boolean {
  switch (p.scope) {
    case "all":
      return true;
    case "products":
      return p.products.includes(product.id);
    case "categories":
      return product.categoryPath.some((c) => p.categories.includes(c));
    case "brands":
      return !!product.brand && p.brands.includes(product.brand);
  }
}

function applyUnitDiscount(base: number, p: PricingPromotion): number {
  let d = p.discountType === "percentage" ? (base * Math.min(p.discountValue, 100)) / 100 : p.discountValue;
  if (p.maxDiscount != null && p.maxDiscount > 0) d = Math.min(d, p.maxDiscount);
  return r(Math.max(0, base - Math.min(d, base)));
}

export function priceProduct(
  product: PricingProduct,
  promotions: PricingPromotion[],
  flash?: PricingFlashItem | null,
): ProductPrice {
  const base = r(product.basePrice);
  if (flash && flash.remaining > 0 && flash.salePrice < base) {
    return {
      basePrice: base,
      finalPrice: r(flash.salePrice),
      discount: r(base - flash.salePrice),
      flashSaleId: flash.flashSaleId,
      label: flash.flashSaleName,
    };
  }
  const candidates = promotions
    .filter((p) => (p.discountType === "percentage" || p.discountType === "fixed") && p.minOrderAmount <= 0)
    .filter((p) => promotionMatchesProduct(p, product))
    .map((p) => ({ p, price: applyUnitDiscount(base, p) }))
    .filter((c) => c.price < base)
    .sort((a, b) => b.p.priority - a.p.priority || a.price - b.price);
  const best = candidates[0];
  if (!best) return { basePrice: base, finalPrice: base, discount: 0 };
  return {
    basePrice: base,
    finalPrice: best.price,
    discount: r(base - best.price),
    promotionId: best.p.id,
    label: best.p.name,
  };
}

/* --------------------------------- Cart ---------------------------------- */

export type CartLineInput = {
  key: string;
  product: PricingProduct;
  quantity: number;
  flash?: PricingFlashItem | null;
};

export type CouponInput = {
  id: string;
  code: string;
  type: "percentage" | "fixed" | "free_shipping";
  value: number;
  minOrderValue: number;
  maxDiscount?: number | null;
  products: string[];
  categories: string[];
  combinableWithPromotions: boolean;
};

export type CartTotalsInput = {
  lines: CartLineInput[];
  promotions: PricingPromotion[];
  coupon?: CouponInput | null;
  shippingFee: number;
  freeShippingAbove?: number | null;
  allowCouponWithPromotions: boolean;
  tax: { enabled: boolean; rate: number; inclusive: boolean };
};

export type PricedLine = {
  key: string;
  quantity: number;
  unitPrice: number;
  finalUnitPrice: number;
  lineTotal: number;
  promotionId?: string;
  flashSaleId?: string;
  label?: string;
};

export type CartTotals = {
  lines: PricedLine[];
  subtotal: number;
  productDiscount: number;
  cartDiscount: number;
  cartPromotion?: { id: string; name: string; amount: number };
  couponDiscount: number;
  couponApplied: boolean;
  couponMessage?: string;
  freeShipping: boolean;
  freeShippingReason?: string;
  shippingFee: number;
  taxableAmount: number;
  taxAmount: number;
  taxInclusive: boolean;
  total: number;
  appliedPromotions: { id: string; name: string; amount: number }[];
};

export function calculateCart(input: CartTotalsInput): CartTotals {
  const { promotions } = input;

  // 1. Product-level pricing.
  const lines: PricedLine[] = input.lines.map((l) => {
    const p = priceProduct(l.product, promotions, l.flash);
    return {
      key: l.key,
      quantity: l.quantity,
      unitPrice: p.basePrice,
      finalUnitPrice: p.finalPrice,
      lineTotal: r(p.finalPrice * l.quantity),
      promotionId: p.promotionId,
      flashSaleId: p.flashSaleId,
      label: p.label,
    };
  });
  const subtotal = r(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  const afterProduct = r(lines.reduce((s, l) => s + l.lineTotal, 0));
  const productDiscount = r(subtotal - afterProduct);

  const applied = new Map<string, { id: string; name: string; amount: number }>();
  for (const l of lines) {
    if (l.promotionId) {
      const promo = promotions.find((p) => p.id === l.promotionId)!;
      const prev = applied.get(promo.id) ?? { id: promo.id, name: promo.name, amount: 0 };
      prev.amount = r(prev.amount + (l.unitPrice - l.finalUnitPrice) * l.quantity);
      applied.set(promo.id, prev);
    }
  }

  // 2. Cart-level: pick the single best of cart / BOGO / bundle.
  const undiscounted = lines
    .map((l, i) => ({ l, product: input.lines[i].product }))
    .filter(({ l }) => !l.promotionId && !l.flashSaleId);
  const cartOptions: { id: string; name: string; amount: number }[] = [];
  for (const p of promotions) {
    if (afterProduct < (p.minOrderAmount || 0)) continue;
    if (p.discountType === "cart") {
      const eligible = lines
        .filter((_, i) => promotionMatchesProduct(p, input.lines[i].product))
        .reduce((s, l) => s + l.lineTotal, 0);
      if (eligible <= 0) continue;
      let amt =
        p.valueType === "fixed" ? Math.min(p.discountValue, eligible) : (eligible * Math.min(p.discountValue, 100)) / 100;
      if (p.maxDiscount != null && p.maxDiscount > 0) amt = Math.min(amt, p.maxDiscount);
      cartOptions.push({ id: p.id, name: p.name, amount: r(amt) });
    } else if (p.discountType === "bogo") {
      let amt = 0;
      for (const { l, product } of undiscounted) {
        if (!promotionMatchesProduct(p, product)) continue;
        amt += Math.floor(l.quantity / 2) * l.finalUnitPrice;
      }
      if (p.maxDiscount != null && p.maxDiscount > 0) amt = Math.min(amt, p.maxDiscount);
      if (amt > 0) cartOptions.push({ id: p.id, name: p.name, amount: r(amt) });
    } else if (p.discountType === "bundle" && p.bundleProducts.length > 1) {
      const inBundle = p.bundleProducts.map((pid) => undiscounted.find(({ product }) => product.id === pid));
      if (inBundle.some((x) => !x)) continue;
      const sets = Math.min(...inBundle.map((x) => x!.l.quantity));
      const setPrice = inBundle.reduce((s, x) => s + x!.l.finalUnitPrice, 0);
      let amt =
        p.valueType === "fixed"
          ? Math.min(p.discountValue * sets, setPrice * sets)
          : (setPrice * sets * Math.min(p.discountValue, 100)) / 100;
      if (p.maxDiscount != null && p.maxDiscount > 0) amt = Math.min(amt, p.maxDiscount);
      if (amt > 0) cartOptions.push({ id: p.id, name: p.name, amount: r(amt) });
    }
  }
  cartOptions.sort((a, b) => {
    const pa = promotions.find((p) => p.id === a.id)!.priority;
    const pb = promotions.find((p) => p.id === b.id)!.priority;
    return pb - pa || b.amount - a.amount;
  });
  const cartPromotion = cartOptions[0];
  const cartDiscount = r(Math.min(cartPromotion?.amount ?? 0, afterProduct));
  if (cartPromotion && cartDiscount > 0) applied.set(cartPromotion.id, { ...cartPromotion, amount: cartDiscount });

  // 3. Coupon.
  let couponDiscount = 0;
  let couponApplied = false;
  let couponMessage: string | undefined;
  let couponFreeShipping = false;
  const afterCart = r(afterProduct - cartDiscount);
  const c = input.coupon;
  if (c) {
    const anyPromo = applied.size > 0 || lines.some((l) => l.flashSaleId);
    const appliedCombinable = [...applied.keys()].every((id) => promotions.find((p) => p.id === id)?.combinableWithCoupons);
    const flashUsed = lines.some((l) => l.flashSaleId);
    if (anyPromo && !(input.allowCouponWithPromotions && c.combinableWithPromotions && appliedCombinable && !flashUsed)) {
      couponMessage = "This coupon cannot be combined with the offers already applied to your cart.";
    } else if (afterCart < c.minOrderValue) {
      couponMessage = `Add items worth Rs. ${r(c.minOrderValue - afterCart)} more to use this coupon.`;
    } else {
      const restricted = c.products.length > 0 || c.categories.length > 0;
      const eligibleBase = restricted
        ? lines
            .filter((_, i) => {
              const prod = input.lines[i].product;
              return c.products.includes(prod.id) || prod.categoryPath.some((x) => c.categories.includes(x));
            })
            .reduce((s, l) => s + l.lineTotal, 0)
        : afterCart;
      if (eligibleBase <= 0) {
        couponMessage = "This coupon does not apply to the items in your cart.";
      } else if (c.type === "free_shipping") {
        couponApplied = true;
        couponFreeShipping = true;
      } else {
        let amt = c.type === "percentage" ? (eligibleBase * Math.min(c.value, 100)) / 100 : c.value;
        if (c.maxDiscount != null && c.maxDiscount > 0) amt = Math.min(amt, c.maxDiscount);
        couponDiscount = r(Math.min(amt, eligibleBase, afterCart));
        couponApplied = true;
      }
    }
  }

  const taxable = r(Math.max(0, afterCart - couponDiscount));

  // 4. Shipping.
  let freeShipping = false;
  let freeShippingReason: string | undefined;
  const freeDeliveryPromo = promotions.find(
    (p) =>
      p.discountType === "free_delivery" &&
      taxable >= (p.minOrderAmount || 0) &&
      input.lines.some((l) => promotionMatchesProduct(p, l.product)),
  );
  if (input.lines.length === 0) {
    freeShipping = true;
  } else if (couponFreeShipping) {
    freeShipping = true;
    freeShippingReason = `Coupon ${c!.code}`;
  } else if (freeDeliveryPromo) {
    freeShipping = true;
    freeShippingReason = freeDeliveryPromo.name;
    applied.set(freeDeliveryPromo.id, { id: freeDeliveryPromo.id, name: freeDeliveryPromo.name, amount: input.shippingFee });
  } else if (input.freeShippingAbove && input.freeShippingAbove > 0 && taxable >= input.freeShippingAbove) {
    freeShipping = true;
    freeShippingReason = `Orders above Rs. ${input.freeShippingAbove}`;
  }
  const shippingFee = freeShipping ? 0 : r(input.shippingFee);

  // 5. VAT.
  let taxAmount = 0;
  let total = taxable + shippingFee;
  if (input.tax.enabled && input.tax.rate > 0) {
    if (input.tax.inclusive) {
      taxAmount = r((taxable * input.tax.rate) / (100 + input.tax.rate));
    } else {
      taxAmount = r((taxable * input.tax.rate) / 100);
      total += taxAmount;
    }
  }

  return {
    lines,
    subtotal,
    productDiscount,
    cartDiscount,
    cartPromotion: cartPromotion && cartDiscount > 0 ? { ...cartPromotion, amount: cartDiscount } : undefined,
    couponDiscount,
    couponApplied,
    couponMessage,
    freeShipping,
    freeShippingReason,
    shippingFee,
    taxableAmount: taxable,
    taxAmount,
    taxInclusive: input.tax.inclusive,
    total: r(total),
    appliedPromotions: [...applied.values()],
  };
}
