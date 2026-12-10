import { Schema, type InferSchemaType, type Types } from "mongoose";
import { defineModel, ObjectId } from "./_helpers";

export const APPROVAL_STATUSES = ["draft", "pending", "approved", "rejected"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const DISCOUNT_TYPES = [
  "percentage",
  "fixed",
  "bogo",
  "free_delivery",
  "cart",
  "bundle",
] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/**
 * Promotions cover Festival Offers (kind=festival), Special Sales and Discount
 * Campaigns. Scope (all / products / categories / brands) handles product-,
 * category- and brand-specific discounts.
 */
const promotionSchema = new Schema(
  {
    kind: { type: String, enum: ["festival", "special", "discount_campaign"], required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    festivalName: { type: String, trim: true },
    description: { type: String, maxlength: 3000 },
    bannerImage: String,
    desktopBanner: String,
    mobileBanner: String,
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    discountType: { type: String, enum: DISCOUNT_TYPES, required: true },
    /** percentage (0-100) or fixed NPR; bundle: percentage off bundle items */
    discountValue: { type: Number, default: 0, min: 0 },
    valueType: { type: String, enum: ["percentage", "fixed"], default: "percentage" },
    scope: { type: String, enum: ["all", "products", "categories", "brands"], default: "all" },
    products: [{ type: ObjectId, ref: "Product" }],
    categories: [{ type: ObjectId, ref: "Category" }],
    brands: [{ type: ObjectId, ref: "Brand" }],
    bundleProducts: [{ type: ObjectId, ref: "Product" }],
    minOrderAmount: { type: Number, default: 0 },
    maxDiscount: { type: Number },
    couponCode: { type: String, uppercase: true, trim: true },
    priority: { type: Number, default: 0 },
    showOnHomepage: { type: Boolean, default: true },
    showOnProductPages: { type: Boolean, default: true },
    showInAnnouncementBar: { type: Boolean, default: false },
    combinableWithCoupons: { type: Boolean, default: false },
    approvalStatus: { type: String, enum: APPROVAL_STATUSES, default: "draft", index: true },
    isPublished: { type: Boolean, default: false },
    rejectionReason: String,
    createdBy: { type: ObjectId, ref: "User" },
    approvedBy: { type: ObjectId, ref: "User" },
    approvedAt: Date,
    startNotifiedAt: Date,
    endNotifiedAt: Date,
  },
  { timestamps: true },
);
export type PromotionDoc = InferSchemaType<typeof promotionSchema> & { _id: Types.ObjectId };
export const Promotion = defineModel("Promotion", promotionSchema);

/* ------------------------------- Flash sale ------------------------------- */
const flashSaleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: String,
    banner: String,
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    items: [
      {
        product: { type: ObjectId, ref: "Product", required: true },
        salePrice: { type: Number, required: true, min: 0 },
        quantityLimit: { type: Number, required: true, min: 1 },
        remaining: { type: Number, required: true, min: 0 },
        perCustomerLimit: { type: Number, default: 0 }, // 0 = unlimited
      },
    ],
    approvalStatus: { type: String, enum: APPROVAL_STATUSES, default: "draft", index: true },
    isPublished: { type: Boolean, default: false },
    rejectionReason: String,
    createdBy: { type: ObjectId, ref: "User" },
    approvedBy: { type: ObjectId, ref: "User" },
    approvedAt: Date,
  },
  { timestamps: true },
);
export type FlashSaleDoc = InferSchemaType<typeof flashSaleSchema> & { _id: Types.ObjectId };
export const FlashSale = defineModel("FlashSale", flashSaleSchema);

/* --------------------------------- Coupon --------------------------------- */
const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: String,
    category: {
      type: String,
      enum: ["general", "first_order", "festival", "customer_specific"],
      default: "general",
    },
    type: { type: String, enum: ["percentage", "fixed", "free_shipping"], required: true },
    value: { type: Number, default: 0, min: 0 },
    minOrderValue: { type: Number, default: 0 },
    maxDiscount: Number,
    usageLimit: Number, // total, null = unlimited
    perCustomerLimit: { type: Number, default: 1 },
    usedCount: { type: Number, default: 0 },
    startsAt: Date,
    endsAt: Date,
    products: [{ type: ObjectId, ref: "Product" }],
    categories: [{ type: ObjectId, ref: "Category" }],
    customers: [{ type: ObjectId, ref: "User" }],
    combinableWithPromotions: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export type CouponDoc = InferSchemaType<typeof couponSchema> & { _id: Types.ObjectId };
export const Coupon = defineModel("Coupon", couponSchema);

/* --------------------------------- Banner --------------------------------- */
/** `hero_default` banners fill the homepage hero when no promotional `hero` banner is live. */
export const BANNER_POSITIONS = ["hero", "hero_default", "top_promo", "festival", "mid_page", "category", "announcement"] as const;
const bannerSchema = new Schema(
  {
    heading: { type: String, required: true, trim: true },
    subheading: String,
    description: String,
    showText: { type: Boolean, default: true },
    buttonText: String,
    link: String,
    desktopImage: String,
    mobileImage: String,
    position: { type: String, enum: BANNER_POSITIONS, default: "hero", index: true },
    order: { type: Number, default: 0 },
    startsAt: Date,
    endsAt: Date,
    isPublished: { type: Boolean, default: false },
    theme: { type: String, enum: ["navy", "orange", "light"], default: "navy" },
    createdBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export const Banner = defineModel("Banner", bannerSchema);
/** Display order, used by both the storefront and the dashboard so they always agree. */
export const BANNER_SORT = { order: 1, createdAt: -1 } as const;

/* ------------------------------- Newsletter ------------------------------- */
const newsletterSchema = new Schema(
  { email: { type: String, required: true, unique: true, lowercase: true }, consent: { type: Boolean, default: true } },
  { timestamps: true },
);
export const Newsletter = defineModel("Newsletter", newsletterSchema);
