import type { MetadataRoute } from "next";
import { connectDB } from "@/lib/db";
import { Product, Category, Brand } from "@/models/catalog";
import { CmsPage } from "@/models/system";
import { Promotion } from "@/models/marketing";
import { liveFilter } from "@/services/promotions";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const statics: MetadataRoute.Sitemap = ["", "/products", "/offers", "/flash-sale", "/track-order"].map((p) => ({ url: base + p, changeFrequency: "daily", priority: p ? 0.7 : 1 }));
  try {
    await connectDB();
    const [products, cats, brands, pages, promos] = await Promise.all([
      Product.find({ status: "published", isActive: true }).select("slug updatedAt").lean(),
      Category.find({ isPublished: true }).select("slug updatedAt").lean(),
      Brand.find({ isActive: true }).select("slug updatedAt").lean(),
      CmsPage.find({ isPublished: true }).select("slug updatedAt").lean(),
      Promotion.find(liveFilter()).select("slug updatedAt").lean(),
    ]);
    return [
      ...statics,
      ...products.map((p) => ({ url: `${base}/products/${p.slug}`, lastModified: p.updatedAt, priority: 0.8 })),
      ...cats.map((c) => ({ url: `${base}/category/${c.slug}`, lastModified: c.updatedAt, priority: 0.7 })),
      ...brands.map((b) => ({ url: `${base}/brands/${b.slug}`, lastModified: b.updatedAt, priority: 0.5 })),
      ...pages.map((p) => ({ url: `${base}/pages/${p.slug}`, lastModified: p.updatedAt, priority: 0.3 })),
      ...promos.map((p) => ({ url: `${base}/offers/${p.slug}`, lastModified: p.updatedAt, priority: 0.6 })),
    ];
  } catch {
    return statics;
  }
}
