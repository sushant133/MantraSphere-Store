import { z } from "zod";
import { INQUIRY_CATEGORY_VALUES } from "@/lib/contact";

/* --------------------------------- Helpers -------------------------------- */
export const bool = z.preprocess((v) => v === true || v === "on" || v === "true" || v === "1", z.boolean());
export const optStr = (max = 500) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v), z.string().max(max).optional());
export const reqStr = (label: string, max = 200) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max);
export const optNum = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().min(0).optional());
export const num = (label: string) => z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number({ error: `${label} is required` }).min(0, `${label} cannot be negative`));
export const int = (label: string) => z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number({ error: `${label} is required` }).int().min(0));
export const idList = z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.string().regex(/^[a-f0-9]{24}$/i)));
export const strList = z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.string()));
export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

export const nepalPhone = z
  .string()
  .trim()
  .regex(/^(\+977[- ]?)?(9[78]\d{8}|0\d{1,2}-?\d{6,7})$/, "Enter a valid Nepali phone number (e.g. 98XXXXXXXX)");

export const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");

/* ---------------------------------- Auth ---------------------------------- */
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required").max(128),
});

export const staffLoginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3, "Enter your email or username").max(120),
  password: z.string().min(1, "Password is required").max(128),
});

export const registerSchema = z
  .object({
    name: reqStr("Full name", 100),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    phone: nepalPhone,
    password,
    confirmPassword: z.string(),
    marketingConsent: bool.optional(),
  })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email") });
export const resetSchema = z
  .object({ token: z.string().min(20), password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Current password is required"), password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

/* --------------------------------- Address -------------------------------- */
export const addressFields = {
  province: reqStr("Province", 60),
  district: reqStr("District", 60),
  municipality: reqStr("Municipality", 100),
  ward: z.preprocess((v) => Number(v), z.number({ error: "Ward is required" }).int().min(1, "Ward is required").max(40)),
  street: reqStr("Street / tole", 200),
  landmark: optStr(200),
};

export const checkoutSchema = z.object({
  name: reqStr("Full name", 100),
  phone: nepalPhone,
  email: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toLowerCase().email("Enter a valid email").optional()),
  ...addressFields,
  notes: optStr(500),
  paymentMethod: z.enum(["cod", "esewa", "khalti", "fonepay", "bank_transfer"], { error: "Choose a payment method" }),
  couponCode: optStr(40),
});
export type CheckoutValues = z.input<typeof checkoutSchema>;

export const addressBookSchema = z.object({
  label: optStr(30),
  fullName: reqStr("Full name", 100),
  phone: nepalPhone,
  ...addressFields,
  isDefault: bool.optional(),
});

/* --------------------------------- Catalog -------------------------------- */
export const productSchema = z.object({
  name: reqStr("Product name", 200),
  slug: optStr(200),
  sku: reqStr("SKU", 60),
  shortDescription: optStr(500),
  description: optStr(20000),
  category: objectId,
  brand: z.preprocess((v) => (v === "" ? undefined : v), objectId.optional()),
  regularPrice: num("Regular price"),
  sellingPrice: num("Selling price"),
  discountPrice: optNum,
  costPrice: optNum,
  stock: int("Stock"),
  lowStockThreshold: int("Low stock threshold"),
  images: z.array(z.object({ url: z.string().url(), alt: z.string().max(200).optional() })).max(12).default([]),
  specifications: z.array(z.object({ key: z.string().trim().min(1).max(80), value: z.string().trim().max(300) })).max(60).default([]),
  hasVariants: z.boolean().default(false),
  variants: z
    .array(
      z.object({
        _id: z.string().optional(),
        sku: z.string().trim().min(1, "Variant SKU required").max(60),
        color: z.string().trim().max(40).optional(),
        size: z.string().trim().max(40).optional(),
        price: z.number().min(0).optional().nullable(),
        stock: z.number().int().min(0),
        isActive: z.boolean().default(true),
      }),
    )
    .max(100)
    .default([]),
  tags: z.array(z.string().trim().max(40)).max(30).default([]),
  warranty: optStr(200),
  deliveryInfo: optStr(300),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  isActive: z.boolean().default(true),
  status: z.enum(["draft", "published"]).default("draft"),
  seoTitle: optStr(160),
  seoDescription: optStr(320),
}).refine((d) => d.sellingPrice <= d.regularPrice, { message: "Selling price cannot exceed the regular price (MRP)", path: ["sellingPrice"] })
  .refine((d) => d.discountPrice == null || d.discountPrice < d.sellingPrice, { message: "Discount price must be lower than the selling price", path: ["discountPrice"] });
export type ProductInput = z.input<typeof productSchema>;

export const categorySchema = z.object({
  name: reqStr("Name", 80),
  slug: optStr(80),
  parent: z.preprocess((v) => (v === "" ? null : v), objectId.nullable().optional()),
  description: optStr(1000),
  image: optStr(500),
  order: z.preprocess((v) => Number(v || 0), z.number().int()),
  isPublished: bool,
  isFeatured: bool,
});

export const brandSchema = z.object({
  name: reqStr("Name", 80),
  slug: optStr(80),
  logo: optStr(500),
  description: optStr(1000),
  isActive: bool,
  isFeatured: bool,
});

/* -------------------------------- Marketing ------------------------------- */
export const promotionSchema = z
  .object({
    kind: z.enum(["festival", "special", "discount_campaign"]),
    name: reqStr("Campaign name", 120),
    slug: optStr(120),
    festivalName: optStr(80),
    description: optStr(3000),
    bannerImage: optStr(500),
    desktopBanner: optStr(500),
    mobileBanner: optStr(500),
    startsAt: reqStr("Start date & time"),
    endsAt: reqStr("End date & time"),
    discountType: z.enum(["percentage", "fixed", "bogo", "free_delivery", "cart", "bundle"]),
    discountValue: num("Discount value"),
    valueType: z.enum(["percentage", "fixed"]).default("percentage"),
    scope: z.enum(["all", "products", "categories", "brands"]),
    products: idList,
    categories: idList,
    brands: idList,
    bundleProducts: idList,
    minOrderAmount: optNum,
    maxDiscount: optNum,
    couponCode: optStr(40),
    priority: z.preprocess((v) => Number(v || 0), z.number().int().min(0).max(1000)),
    showOnHomepage: bool,
    showOnProductPages: bool,
    showInAnnouncementBar: bool,
    combinableWithCoupons: bool,
    intent: z.enum(["draft", "submit", "publish"]).default("draft"),
  })
  .refine((d) => d.discountType !== "percentage" || d.discountValue <= 100, { message: "Percentage cannot exceed 100", path: ["discountValue"] })
  .refine((d) => d.scope !== "products" || d.products.length > 0, { message: "Select at least one product", path: ["products"] })
  .refine((d) => d.scope !== "categories" || d.categories.length > 0, { message: "Select at least one category", path: ["categories"] })
  .refine((d) => d.scope !== "brands" || d.brands.length > 0, { message: "Select at least one brand", path: ["brands"] })
  .refine((d) => d.discountType !== "bundle" || d.bundleProducts.length >= 2, { message: "A bundle needs at least two products", path: ["bundleProducts"] });

export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "3–30 letters, numbers, - or _"),
  description: optStr(300),
  category: z.enum(["general", "first_order", "festival", "customer_specific"]),
  type: z.enum(["percentage", "fixed", "free_shipping"]),
  value: optNum,
  minOrderValue: optNum,
  maxDiscount: optNum,
  usageLimit: optNum,
  perCustomerLimit: optNum,
  startsAt: optStr(30),
  endsAt: optStr(30),
  products: idList,
  categories: idList,
  customerEmails: optStr(5000),
  combinableWithPromotions: bool,
  isActive: bool,
});

export const bannerSchema = z.object({
  heading: reqStr("Heading", 140),
  subheading: optStr(300),
  description: optStr(600),
  showText: bool,
  buttonText: optStr(40),
  link: z.preprocess((v) => (v === "" ? undefined : v), z.string().max(500).refine((s) => /^\/(?![\\/])/.test(s) || /^https:\/\//.test(s), "Use a relative path (/...) or https:// URL").optional()),
  desktopImage: optStr(500),
  mobileImage: optStr(500),
  position: z.enum(["hero", "hero_default", "top_promo", "festival", "mid_page", "category", "announcement"]),
  theme: z.enum(["navy", "orange", "light"]).default("navy"),
  order: z.preprocess((v) => Number(v || 0), z.number().int()),
  startsAt: optStr(30),
  endsAt: optStr(30),
  isPublished: bool,
});

/* ----------------------------- Customer inquiry ---------------------------- */
export const inquirySchema = z.object({
  name: reqStr("Full name", 100),
  email: z.string().trim().toLowerCase().max(160).email("Enter a valid email"),
  phone: nepalPhone,
  subject: reqStr("Subject", 150),
  category: z.enum(INQUIRY_CATEGORY_VALUES, { error: "Choose an inquiry category" }),
  orderNumber: z.preprocess((v) => (typeof v === "string" ? v.trim().replace(/^#/, "").toUpperCase() || undefined : v), z.string().regex(/^[A-Z0-9-]{4,30}$/, "Enter a valid order ID, e.g. MS26000123").optional()),
  message: z.string({ error: "Message is required" }).trim().min(10, "Please describe your inquiry (at least 10 characters)").max(3000),
});

/* --------------------------------- Admins --------------------------------- */
export const adminSchema = z.object({
  name: reqStr("Full name", 100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z.preprocess((v) => (v === "" ? undefined : v), nepalPhone.optional()),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, "3–30 lowercase letters, numbers, . _ -"),
  password: z.preprocess((v) => (v === "" ? undefined : v), password.optional()),
  avatar: optStr(500),
  role: z.preprocess((v) => (v === "" ? undefined : v), objectId.optional()),
  permissions: strList,
  status: z.enum(["active", "inactive", "suspended"]),
});

export const roleSchema = z.object({
  name: reqStr("Role name", 60),
  description: optStr(300),
  permissions: strList,
});
