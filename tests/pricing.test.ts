import { describe, it, expect } from "vitest";
import { calculateCart, priceProduct, type PricingPromotion, type PricingProduct } from "../src/lib/pricing";

const tv: PricingProduct = { id: "tv", categoryPath: ["electronics", "tvs"], brand: "sony", basePrice: 50000 };
const pan: PricingProduct = { id: "pan", categoryPath: ["kitchen"], brand: "prestige", basePrice: 2000 };
const kettle: PricingProduct = { id: "kettle", categoryPath: ["kitchen"], brand: "philips", basePrice: 3000 };

function promo(p: Partial<PricingPromotion>): PricingPromotion {
  return {
    id: "p",
    name: "Promo",
    discountType: "percentage",
    discountValue: 10,
    scope: "all",
    products: [],
    categories: [],
    brands: [],
    bundleProducts: [],
    minOrderAmount: 0,
    maxDiscount: null,
    priority: 0,
    combinableWithCoupons: false,
    ...p,
  };
}

const noTax = { enabled: false, rate: 13, inclusive: true };

describe("priceProduct", () => {
  it("applies a category percentage discount", () => {
    const res = priceProduct(tv, [promo({ scope: "categories", categories: ["electronics"], discountValue: 10 })]);
    expect(res.finalPrice).toBe(45000);
    expect(res.discount).toBe(5000);
  });

  it("caps percentage discounts at maxDiscount", () => {
    const res = priceProduct(tv, [promo({ discountValue: 50, maxDiscount: 3000 })]);
    expect(res.finalPrice).toBe(47000);
  });

  it("does not stack — highest priority wins, even if smaller", () => {
    const res = priceProduct(tv, [
      promo({ id: "big", discountValue: 30, priority: 1 }),
      promo({ id: "dashain", discountValue: 10, priority: 5 }),
    ]);
    expect(res.promotionId).toBe("dashain");
    expect(res.finalPrice).toBe(45000);
  });

  it("breaks priority ties by best customer price", () => {
    const res = priceProduct(tv, [
      promo({ id: "a", discountValue: 5 }),
      promo({ id: "b", discountType: "fixed", discountValue: 8000 }),
    ]);
    expect(res.promotionId).toBe("b");
  });

  it("flash sale beats promotions while stock remains", () => {
    const flash = { flashSaleId: "f", flashSaleName: "Flash", productId: "tv", salePrice: 39999, remaining: 3 };
    expect(priceProduct(tv, [promo({ discountValue: 50 })], flash).flashSaleId).toBe("f");
    expect(priceProduct(tv, [promo({ discountValue: 50 })], { ...flash, remaining: 0 }).promotionId).toBe("p");
  });

  it("never goes below zero", () => {
    expect(priceProduct(pan, [promo({ discountType: "fixed", discountValue: 99999 })]).finalPrice).toBe(0);
  });

  it("ignores promotions for other brands", () => {
    expect(priceProduct(pan, [promo({ scope: "brands", brands: ["sony"] })]).discount).toBe(0);
  });
});

describe("calculateCart", () => {
  const base = { promotions: [], shippingFee: 150, allowCouponWithPromotions: false, tax: noTax };

  it("totals a simple cart with shipping", () => {
    const t = calculateCart({ ...base, lines: [{ key: "1", product: pan, quantity: 2 }] });
    expect(t.subtotal).toBe(4000);
    expect(t.total).toBe(4150);
  });

  it("applies free shipping above threshold", () => {
    const t = calculateCart({ ...base, freeShippingAbove: 3000, lines: [{ key: "1", product: pan, quantity: 2 }] });
    expect(t.shippingFee).toBe(0);
    expect(t.total).toBe(4000);
  });

  it("applies a percentage coupon", () => {
    const t = calculateCart({
      ...base,
      lines: [{ key: "1", product: pan, quantity: 2 }],
      coupon: { id: "c", code: "SAVE10", type: "percentage", value: 10, minOrderValue: 0, products: [], categories: [], combinableWithPromotions: false },
    });
    expect(t.couponDiscount).toBe(400);
    expect(t.total).toBe(3750);
  });

  it("rejects coupons when the cart already has a non-combinable promotion", () => {
    const t = calculateCart({
      ...base,
      promotions: [promo({ discountValue: 10 })],
      lines: [{ key: "1", product: pan, quantity: 1 }],
      coupon: { id: "c", code: "X", type: "fixed", value: 100, minOrderValue: 0, products: [], categories: [], combinableWithPromotions: true },
    });
    expect(t.couponApplied).toBe(false);
    expect(t.couponMessage).toMatch(/cannot be combined/);
  });

  it("allows combining only when store, coupon and promotion all allow it", () => {
    const t = calculateCart({
      ...base,
      allowCouponWithPromotions: true,
      promotions: [promo({ discountValue: 10, combinableWithCoupons: true })],
      lines: [{ key: "1", product: pan, quantity: 1 }],
      coupon: { id: "c", code: "X", type: "fixed", value: 100, minOrderValue: 0, products: [], categories: [], combinableWithPromotions: true },
    });
    expect(t.couponDiscount).toBe(100);
    expect(t.total).toBe(1800 - 100 + 150);
  });

  it("enforces coupon minimum order value", () => {
    const t = calculateCart({
      ...base,
      lines: [{ key: "1", product: pan, quantity: 1 }],
      coupon: { id: "c", code: "X", type: "fixed", value: 100, minOrderValue: 5000, products: [], categories: [], combinableWithPromotions: false },
    });
    expect(t.couponApplied).toBe(false);
  });

  it("applies BOGO on eligible undiscounted items", () => {
    const t = calculateCart({
      ...base,
      promotions: [promo({ id: "bogo", discountType: "bogo", scope: "categories", categories: ["kitchen"] })],
      lines: [{ key: "1", product: pan, quantity: 3 }],
    });
    expect(t.cartDiscount).toBe(2000);
  });

  it("picks only the single best cart-level promotion", () => {
    const t = calculateCart({
      ...base,
      promotions: [
        promo({ id: "cart", discountType: "cart", discountValue: 5, minOrderAmount: 1000 }),
        promo({ id: "bundle", discountType: "bundle", discountValue: 20, bundleProducts: ["pan", "kettle"] }),
      ],
      lines: [
        { key: "1", product: pan, quantity: 1 },
        { key: "2", product: kettle, quantity: 1 },
      ],
    });
    expect(t.cartPromotion?.id).toBe("bundle");
    expect(t.cartDiscount).toBe(1000);
  });

  it("free delivery promotion zeroes shipping", () => {
    const t = calculateCart({
      ...base,
      promotions: [promo({ id: "fd", discountType: "free_delivery", minOrderAmount: 1000 })],
      lines: [{ key: "1", product: pan, quantity: 1 }],
    });
    expect(t.shippingFee).toBe(0);
  });

  it("computes inclusive VAT without changing the total", () => {
    const t = calculateCart({ ...base, tax: { enabled: true, rate: 13, inclusive: true }, lines: [{ key: "1", product: kettle, quantity: 1 }] });
    expect(t.taxAmount).toBeCloseTo(345.13, 2);
    expect(t.total).toBe(3150);
  });

  it("adds exclusive VAT on top", () => {
    const t = calculateCart({ ...base, tax: { enabled: true, rate: 13, inclusive: false }, lines: [{ key: "1", product: kettle, quantity: 1 }] });
    expect(t.taxAmount).toBe(390);
    expect(t.total).toBe(3540);
  });
});
