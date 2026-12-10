import "server-only";
import { cache } from "react";
import { connectDB } from "@/lib/db";
import { Setting, HOMEPAGE_SECTION_KEYS } from "@/models/system";
import type { HeroMode } from "@/lib/hero";
import type { SocialKey } from "@/lib/contact";

export const DEFAULT_SECTIONS: { key: (typeof HOMEPAGE_SECTION_KEYS)[number]; title: string; limit: number }[] = [
  { key: "hero", title: "Hero Slider", limit: 5 },
  { key: "categories", title: "Shop by Category", limit: 8 },
  { key: "flash_sale", title: "Flash Sale", limit: 8 },
  { key: "festival_offers", title: "Festival Offers", limit: 3 },
  { key: "featured", title: "Featured Products", limit: 8 },
  { key: "best_sellers", title: "Best Sellers", limit: 8 },
  { key: "new_arrivals", title: "New Arrivals", limit: 8 },
  { key: "special_offers", title: "Special Offers", limit: 8 },
  { key: "trending", title: "Trending Now", limit: 8 },
  { key: "brands", title: "Popular Brands", limit: 12 },
  { key: "recommended", title: "Recommended for You", limit: 8 },
  { key: "recently_viewed", title: "Recently Viewed", limit: 8 },
  { key: "reviews", title: "What Our Customers Say", limit: 6 },
  { key: "newsletter", title: "Newsletter", limit: 0 },
];

type Opt<T> = T | null | undefined;
export type HomepageSection = { key: string; title: string; enabled: boolean; order: number; limit: number };
export type SiteSettings = {
  _id: string;
  storeName: string;
  tagline?: string;
  logo?: string;
  contact?: { phone?: string; email?: string; address?: string; whatsapp?: string; hours?: string; responseTime?: string; supportNote?: string; mapEmbed?: string; mapUrl?: string };
  social?: Partial<Record<SocialKey, string>>;
  hero?: { mode?: HeroMode; autoplay?: boolean; intervalSeconds?: number };
  announcement?: { enabled?: boolean; text?: string; link?: string };
  company?: { name?: string; address?: string; pan?: string; vatNumber?: string; phone?: string; email?: string };
  tax?: { vatRegistered?: boolean; vatEnabled?: boolean; vatRate?: number; pricesIncludeTax?: boolean };
  payments?: {
    cod?: { enabled?: boolean; maxOrderAmount?: Opt<number> };
    esewa?: { enabled?: boolean };
    khalti?: { enabled?: boolean };
    fonepay?: { enabled?: boolean };
    bank_transfer?: { enabled?: boolean; instructions?: string };
  };
  promotions?: { requireApproval?: boolean; allowCouponWithPromotions?: boolean };
  shipping?: { defaultFee?: number; freeShippingAbove?: number; estimatedDays?: string };
  homepageSections: HomepageSection[];
  footer?: { about?: string; copyright?: string };
  notifications?: { emailOnNewOrder?: boolean; emailOnLowStock?: boolean; adminEmails?: string[] };
  seo?: { title?: string; description?: string; ogImage?: string };
};

async function loadSettings(): Promise<SiteSettings> {
  await connectDB();
  let s = await Setting.findOne({ key: "site" }).lean();
  if (!s) {
    await Setting.updateOne(
      { key: "site" },
      {
        $setOnInsert: {
          key: "site",
          homepageSections: DEFAULT_SECTIONS.map((d, i) => ({ ...d, enabled: true, order: i })),
          announcement: { enabled: true, text: "Free delivery inside Kathmandu Valley on orders above Rs. 5,000" },
        },
      },
      { upsert: true },
    );
    s = await Setting.findOne({ key: "site" }).lean();
  }
  const settings = JSON.parse(JSON.stringify(s)) as SiteSettings;
  // Ensure every known section exists (new sections added after install).
  const existing = new Map((settings.homepageSections ?? []).map((x) => [x.key, x] as const));
  settings.homepageSections = DEFAULT_SECTIONS.map((d, i) => ({
    key: d.key,
    title: existing.get(d.key)?.title ?? d.title,
    enabled: existing.get(d.key)?.enabled ?? true,
    order: existing.get(d.key)?.order ?? i,
    limit: existing.get(d.key)?.limit ?? d.limit,
  })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return settings;
}

export const getSettings = cache(loadSettings);

/** Payment methods that are enabled in settings AND have server credentials configured. */
export function availablePaymentMethods(settings: SiteSettings) {
  const p = settings.payments ?? {};
  const out: { id: "cod" | "esewa" | "khalti" | "fonepay" | "bank_transfer"; label: string; description: string }[] = [];
  if (p.cod?.enabled) out.push({ id: "cod", label: "Cash on Delivery", description: "Pay in cash when your order arrives." });
  if (p.esewa?.enabled && process.env.ESEWA_PRODUCT_CODE && process.env.ESEWA_SECRET_KEY)
    out.push({ id: "esewa", label: "eSewa", description: "Pay securely with your eSewa wallet." });
  if (p.khalti?.enabled && process.env.KHALTI_SECRET_KEY)
    out.push({ id: "khalti", label: "Khalti", description: "Pay with Khalti wallet, mobile or internet banking." });
  if (p.fonepay?.enabled && process.env.FONEPAY_MERCHANT_CODE && process.env.FONEPAY_SECRET_KEY)
    out.push({ id: "fonepay", label: "Fonepay", description: "Scan & pay through any Fonepay-enabled banking app." });
  if (p.bank_transfer?.enabled)
    out.push({ id: "bank_transfer", label: "Bank Transfer", description: "Transfer to our bank account; we verify before dispatch." });
  return out;
}

export function gatewayCredentialStatus() {
  return {
    esewa: Boolean(process.env.ESEWA_PRODUCT_CODE && process.env.ESEWA_SECRET_KEY),
    khalti: Boolean(process.env.KHALTI_SECRET_KEY),
    fonepay: Boolean(process.env.FONEPAY_MERCHANT_CODE && process.env.FONEPAY_SECRET_KEY),
    cloudinary: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET),
    smtp: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
  };
}
