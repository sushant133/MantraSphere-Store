import { Schema, type InferSchemaType } from "mongoose";
import { defineModel, ObjectId } from "./_helpers";
import { HERO_INTERVAL, HERO_MODES } from "../lib/hero";
import { INQUIRY_CATEGORY_VALUES, INQUIRY_STATUSES } from "../lib/contact";

/* ----------------------------- Website settings ---------------------------- */
export const HOMEPAGE_SECTION_KEYS = [
  "hero",
  "categories",
  "flash_sale",
  "festival_offers",
  "featured",
  "best_sellers",
  "new_arrivals",
  "trending",
  "special_offers",
  "brands",
  "recommended",
  "recently_viewed",
  "reviews",
  "newsletter",
] as const;

const settingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "site" },
    storeName: { type: String, default: "MantraSphere Mart" },
    tagline: { type: String, default: "Electronics, appliances & home essentials across Nepal" },
    logo: String,
    contact: { phone: String, email: String, address: String, whatsapp: String, hours: String, responseTime: String, supportNote: String, mapEmbed: String, mapUrl: String },
    social: { facebook: String, instagram: String, tiktok: String, youtube: String, linkedin: String },
    hero: {
      mode: { type: String, enum: HERO_MODES, default: "auto" },
      autoplay: { type: Boolean, default: true },
      intervalSeconds: { type: Number, default: HERO_INTERVAL.default, min: HERO_INTERVAL.min, max: HERO_INTERVAL.max },
    },
    announcement: { enabled: { type: Boolean, default: true }, text: String, link: String },
    company: {
      name: { type: String, default: "MantraSphere Innovations" },
      address: String,
      pan: String,
      vatNumber: String,
      phone: String,
      email: String,
    },
    tax: {
      vatRegistered: { type: Boolean, default: false },
      vatEnabled: { type: Boolean, default: false },
      vatRate: { type: Number, default: 13 },
      pricesIncludeTax: { type: Boolean, default: true },
    },
    payments: {
      cod: { enabled: { type: Boolean, default: true }, maxOrderAmount: Number },
      esewa: { enabled: { type: Boolean, default: false } },
      khalti: { enabled: { type: Boolean, default: false } },
      fonepay: { enabled: { type: Boolean, default: false } },
      bank_transfer: { enabled: { type: Boolean, default: false }, instructions: String },
    },
    promotions: {
      requireApproval: { type: Boolean, default: true },
      allowCouponWithPromotions: { type: Boolean, default: false },
    },
    shipping: {
      defaultFee: { type: Number, default: 150 },
      freeShippingAbove: { type: Number, default: 0 },
      estimatedDays: { type: String, default: "2-5 business days" },
    },
    homepageSections: {
      type: [{ key: String, title: String, enabled: Boolean, order: Number, limit: Number, _id: false }],
      default: [],
    },
    footer: {
      about: String,
      copyright: String,
    },
    notifications: {
      emailOnNewOrder: { type: Boolean, default: true },
      emailOnLowStock: { type: Boolean, default: false },
      adminEmails: { type: [String], default: [] },
    },
    seo: { title: String, description: String, ogImage: String },
  },
  { timestamps: true },
);
export type SettingDoc = InferSchemaType<typeof settingSchema>;
export const Setting = defineModel("Setting", settingSchema);

/* -------------------------------- CMS pages ------------------------------- */
const cmsPageSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true },
    title: { type: String, required: true },
    body: { type: String, default: "" }, // plain text / light markdown, rendered escaped
    faqs: [{ question: String, answer: String, _id: false }],
    isPublished: { type: Boolean, default: true },
    seo: { title: String, description: String },
    updatedBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export const CmsPage = defineModel("CmsPage", cmsPageSchema);

/* ---------------------------- Customer inquiries -------------------------- */
const inquirySchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    subject: { type: String, required: true },
    category: { type: String, enum: INQUIRY_CATEGORY_VALUES, required: true },
    orderNumber: String,
    message: { type: String, required: true },
    status: { type: String, enum: INQUIRY_STATUSES, default: "new", index: true },
    user: { type: ObjectId, ref: "User" },
    handledBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
inquirySchema.index({ createdAt: -1 });
export const Inquiry = defineModel("Inquiry", inquirySchema);

/* ------------------------------ Notifications ----------------------------- */
const notificationSchema = new Schema(
  {
    audience: { type: String, enum: ["staff", "customer"], required: true, index: true },
    user: { type: ObjectId, ref: "User", index: true }, // specific recipient (optional)
    /** For staff broadcasts: only staff holding `module:view` see it. */
    module: String,
    type: { type: String, required: true },
    title: { type: String, required: true },
    message: String,
    link: String,
    readBy: [{ type: ObjectId, ref: "User" }],
  },
  { timestamps: true },
);
notificationSchema.index({ createdAt: -1 });
export const Notification = defineModel("Notification", notificationSchema);

/* -------------------------------- Audit log ------------------------------- */
const auditSchema = new Schema(
  {
    actor: { type: ObjectId, ref: "User", index: true },
    actorName: String,
    actorRole: String,
    action: { type: String, required: true, index: true },
    module: { type: String, required: true, index: true },
    recordId: String,
    summary: String,
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    ip: String,
    userAgent: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditSchema.index({ createdAt: -1 });
// Audit logs are append-only: block updates at the model layer.
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne"] as const) {
  auditSchema.pre(op, function () {
    throw new Error("Audit logs are immutable");
  });
}
export const AuditLog = defineModel("AuditLog", auditSchema);

/* ------------------------------- Rate limits ------------------------------ */
const rateLimitSchema = new Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RateLimit = defineModel("RateLimit", rateLimitSchema);

/* -------------------------------- Shipping -------------------------------- */
const shippingZoneSchema = new Schema(
  {
    name: { type: String, required: true },
    provinces: [String], // empty = any
    districts: [String], // empty = all districts in the provinces
    fee: { type: Number, required: true, min: 0 },
    freeAbove: Number,
    estimatedDays: String,
    priority: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const ShippingZone = defineModel("ShippingZone", shippingZoneSchema);

const shippingProviderSchema = new Schema(
  {
    name: { type: String, required: true },
    phone: String,
    trackingUrlTemplate: String, // e.g. https://courier.example/track/{tracking}
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const ShippingProvider = defineModel("ShippingProvider", shippingProviderSchema);

const locationSchema = new Schema(
  {
    type: { type: String, enum: ["province", "district", "municipality"], required: true, index: true },
    name: { type: String, required: true },
    parent: { type: ObjectId, ref: "Location", index: true },
    wards: Number,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
locationSchema.index({ type: 1, name: 1, parent: 1 }, { unique: true });
export const Location = defineModel("Location", locationSchema);
