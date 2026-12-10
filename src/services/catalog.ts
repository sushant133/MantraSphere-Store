import "server-only";
import { cache } from "react";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Product, Category, Brand } from "@/models/catalog";
import { escapeRegex } from "@/lib/format";
import { priceProduct, type PricingPromotion, type PricingFlashItem } from "@/lib/pricing";
import { imageOrStock } from "@/lib/stock-images";
import { getPricingPromotions, getFlashItemMap } from "./promotions";

export type CardProduct = {
  id: string;
  name: string;
  slug: string;
  image?: string;
  brandName?: string;
  categoryName?: string;
  regularPrice: number;
  basePrice: number;
  finalPrice: number;
  discountLabel?: string;
  rating: number;
  ratingCount: number;
  inStock: boolean;
  isNewArrival?: boolean;
  flashEndsAt?: string;
  flashRemaining?: number;
};

export const PUBLIC_PRODUCT = { status: "published", isActive: true } as const;

type LeanProduct = {
  _id: unknown;
  name: string;
  slug: string;
  images?: { url: string }[];
  brand?: unknown;
  category?: unknown;
  categoryPath?: unknown[];
  regularPrice: number;
  sellingPrice: number;
  discountPrice?: number | null;
  stock: number;
  hasVariants?: boolean;
  variants?: { stock: number; isActive?: boolean; price?: number | null }[];
  ratingAvg?: number;
  ratingCount?: number;
  isNewArrival?: boolean;
};

export function effectiveBasePrice(p: { sellingPrice: number; discountPrice?: number | null }, variantPrice?: number | null): number {
  if (variantPrice != null && variantPrice > 0) return variantPrice;
  if (p.discountPrice != null && p.discountPrice > 0 && p.discountPrice < p.sellingPrice) return p.discountPrice;
  return p.sellingPrice;
}

export function totalStock(p: LeanProduct): number {
  if (p.hasVariants && p.variants?.length) return p.variants.filter((v) => v.isActive !== false).reduce((s, v) => s + (v.stock ?? 0), 0);
  return p.stock ?? 0;
}

export function toCard(
  p: LeanProduct,
  promos: PricingPromotion[],
  flashMap: Map<string, PricingFlashItem & { endsAt: string }>,
  names?: { brands?: Map<string, string>; categories?: Map<string, string> },
): CardProduct {
  const id = String(p._id);
  const brandId = p.brand && typeof p.brand === "object" && "_id" in (p.brand as object) ? String((p.brand as { _id: unknown })._id) : p.brand ? String(p.brand) : null;
  const brandName =
    p.brand && typeof p.brand === "object" && "name" in (p.brand as object) ? (p.brand as { name: string }).name : brandId ? names?.brands?.get(brandId) : undefined;
  const base = effectiveBasePrice(p);
  const flash = flashMap.get(id);
  const priced = priceProduct({ id, categoryPath: (p.categoryPath ?? []).map(String), brand: brandId, basePrice: base }, promos, flash);
  return {
    id,
    name: p.name,
    slug: p.slug,
    image: p.images?.[0]?.url,
    brandName,
    regularPrice: Math.max(p.regularPrice ?? 0, base),
    basePrice: base,
    finalPrice: priced.finalPrice,
    discountLabel: priced.label,
    rating: p.ratingAvg ?? 0,
    ratingCount: p.ratingCount ?? 0,
    inStock: totalStock(p) > 0,
    isNewArrival: p.isNewArrival,
    flashEndsAt: priced.flashSaleId ? flash?.endsAt : undefined,
    flashRemaining: priced.flashSaleId ? flash?.remaining : undefined,
  };
}

export async function pricingContext() {
  const [promos, flashMap] = await Promise.all([getPricingPromotions(), getFlashItemMap()]);
  return { promos, flashMap };
}

export async function toCards(docs: LeanProduct[]): Promise<CardProduct[]> {
  const { promos, flashMap } = await pricingContext();
  const image = await productImageResolver();
  return docs.map((d) => ({ ...toCard(d, promos, flashMap), image: image(d) }));
}

/* ------------------------------- Categories ------------------------------- */

/** Main image of a product: its own upload, or a stock photo for its category. */
export const productImageResolver = cache(async () => {
  await connectDB();
  const slugs = new Map((await Category.find().select("slug").lean()).map((c) => [String(c._id), c.slug]));
  return (p: { images?: { url: string }[] | null; category?: unknown; categoryPath?: unknown[] | null }) =>
    imageOrStock(p.images?.[0]?.url, [p.category, ...[...(p.categoryPath ?? [])].reverse()].map((id) => slugs.get(String(id))));
});

export type CategoryNode = { id: string; name: string; slug: string; image?: string; icon?: string; parent: string | null; order: number; children: CategoryNode[] };

export const getCategoryTree = cache(async (includeUnpublished = false): Promise<CategoryNode[]> => {
  await connectDB();
  const cats = await Category.find(includeUnpublished ? {} : { isPublished: true }).sort({ order: 1, name: 1 }).lean();
  const nodes = new Map<string, CategoryNode>();
  for (const c of cats)
    nodes.set(String(c._id), {
      id: String(c._id),
      name: c.name,
      slug: c.slug,
      image: includeUnpublished ? (c.image ?? undefined) : imageOrStock(c.image, [c.slug]),
      icon: c.icon ?? undefined,
      parent: c.parent ? String(c.parent) : null,
      order: c.order ?? 0,
      children: [],
    });
  const roots: CategoryNode[] = [];
  for (const n of nodes.values()) {
    if (n.parent && nodes.has(n.parent)) nodes.get(n.parent)!.children.push(n);
    else if (!n.parent) roots.push(n);
  }
  return roots;
});

export async function categoryPathFor(categoryId: string): Promise<mongoose.Types.ObjectId[]> {
  await connectDB();
  const path: mongoose.Types.ObjectId[] = [];
  let current = await Category.findById(categoryId).select("parent").lean();
  let guard = 0;
  while (current && guard++ < 10) {
    path.unshift(current._id as mongoose.Types.ObjectId);
    current = current.parent ? await Category.findById(current.parent).select("parent").lean() : null;
  }
  return path;
}

/* --------------------------------- Listing -------------------------------- */

export type ListParams = {
  q?: string;
  category?: string; // slug
  brands?: string[]; // slugs
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  onSale?: boolean;
  rating?: number;
  sort?: "relevance" | "newest" | "price_asc" | "price_desc" | "popular" | "rating";
  page?: number;
  perPage?: number;
  flag?: "featured" | "new" | "best" | "trending";
};

/** Builds a typo-tolerant regex: each character may be followed by one extra character. */
export function fuzzyRegex(term: string): RegExp {
  const chars = [...term.toLowerCase()].map(escapeRegex);
  return new RegExp(chars.join(".?"), "i");
}

export async function listProducts(params: ListParams) {
  await connectDB();
  const perPage = Math.min(Math.max(params.perPage ?? 24, 1), 60);
  const page = Math.max(params.page ?? 1, 1);
  const filter: Record<string, unknown> = { ...PUBLIC_PRODUCT };

  let category: { _id: unknown; name: string; slug: string; description?: string | null } | null = null;
  if (params.category) {
    category = await Category.findOne({ slug: params.category, isPublished: true }).lean();
    if (!category) return { items: [], total: 0, page, pages: 0, category: null, facets: { brands: [] } };
    filter.categoryPath = category._id;
  }
  if (params.brands?.length) {
    const b = await Brand.find({ slug: { $in: params.brands } }).select("_id").lean();
    filter.brand = { $in: b.map((x) => x._id) };
  }
  if (params.minPrice != null || params.maxPrice != null) {
    filter.sellingPrice = {
      ...(params.minPrice != null ? { $gte: params.minPrice } : {}),
      ...(params.maxPrice != null ? { $lte: params.maxPrice } : {}),
    };
  }
  if (params.inStock) filter.$or = [{ stock: { $gt: 0 } }, { "variants.stock": { $gt: 0 } }];
  if (params.rating) filter.ratingAvg = { $gte: params.rating };
  if (params.flag === "featured") filter.isFeatured = true;
  if (params.flag === "new") filter.isNewArrival = true;
  if (params.flag === "best") filter.isBestSeller = true;
  if (params.flag === "trending") filter.isTrending = true;

  const q = params.q?.trim().slice(0, 80);
  let useText = false;
  if (q) {
    const textCount = await Product.countDocuments({ ...filter, $text: { $search: q } });
    if (textCount > 0) {
      filter.$text = { $search: q };
      useText = true;
    } else {
      // Typo tolerant fallback over name/sku/tags.
      const terms = q.split(/\s+/).filter((t) => t.length >= 2).slice(0, 5);
      filter.$and = terms.map((t) => {
        const rx = t.length >= 4 ? fuzzyRegex(t) : new RegExp(escapeRegex(t), "i");
        return { $or: [{ name: rx }, { sku: rx }, { tags: rx }] };
      });
    }
  }

  if (params.onSale) {
    // On-sale = manual discount OR covered by a live promotion / flash sale.
    const { promos, flashMap } = await pricingContext();
    const or: Record<string, unknown>[] = [{ discountPrice: { $gt: 0 } }, { _id: { $in: [...flashMap.keys()].map((id) => new mongoose.Types.ObjectId(id)) } }];
    for (const p of promos.filter((x) => x.discountType === "percentage" || x.discountType === "fixed")) {
      if (p.scope === "all") or.push({});
      if (p.scope === "products") or.push({ _id: { $in: p.products } });
      if (p.scope === "categories") or.push({ categoryPath: { $in: p.categories } });
      if (p.scope === "brands") or.push({ brand: { $in: p.brands } });
    }
    filter.$and = [...((filter.$and as object[]) ?? []), { $or: or }];
  }

  const sortMap: Record<string, Record<string, 1 | -1 | { $meta: "textScore" }>> = {
    newest: { createdAt: -1 },
    price_asc: { sellingPrice: 1 },
    price_desc: { sellingPrice: -1 },
    popular: { soldCount: -1 },
    rating: { ratingAvg: -1, ratingCount: -1 },
    relevance: useText ? { score: { $meta: "textScore" } } : { soldCount: -1, createdAt: -1 },
  };
  const sort = sortMap[params.sort ?? (q ? "relevance" : "newest")] ?? sortMap.newest;

  const query = Product.find(filter, useText ? { score: { $meta: "textScore" } } : {})
    .populate("brand", "name slug")
    .sort(sort)
    .skip((page - 1) * perPage)
    .limit(perPage);
  const [docs, total] = await Promise.all([query.lean(), Product.countDocuments(filter)]);

  // Brand facets for the current result set (ignoring brand filter itself).
  const facetFilter = { ...filter };
  delete facetFilter.brand;
  const brandIds = await Product.distinct("brand", facetFilter);
  const brands = await Brand.find({ _id: { $in: brandIds }, isActive: true }).select("name slug").sort({ name: 1 }).lean();

  return {
    items: await toCards(docs as unknown as LeanProduct[]),
    total,
    page,
    pages: Math.ceil(total / perPage),
    category: category ? { id: String(category._id), name: category.name, slug: category.slug, description: category.description ?? undefined } : null,
    facets: { brands: brands.map((b) => ({ name: b.name, slug: b.slug })) },
  };
}

export async function productsByFilter(filter: Record<string, unknown>, sort: Record<string, 1 | -1>, limit: number) {
  await connectDB();
  const docs = await Product.find({ ...PUBLIC_PRODUCT, ...filter }).populate("brand", "name").sort(sort).limit(limit).lean();
  return toCards(docs as unknown as LeanProduct[]);
}

export async function productsByIds(ids: string[], limit = 12) {
  const valid = ids.filter((i) => mongoose.isValidObjectId(i)).slice(0, limit);
  if (!valid.length) return [];
  await connectDB();
  const docs = await Product.find({ ...PUBLIC_PRODUCT, _id: { $in: valid } }).populate("brand", "name").lean();
  const cards = await toCards(docs as unknown as LeanProduct[]);
  return valid.map((id) => cards.find((c) => c.id === id)).filter(Boolean) as CardProduct[];
}

export async function searchSuggestions(q: string) {
  await connectDB();
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return { products: [], categories: [] };
  const rx = term.length >= 4 ? fuzzyRegex(term) : new RegExp(escapeRegex(term), "i");
  const [image, products, categories] = await Promise.all([
    productImageResolver(),
    Product.find({ ...PUBLIC_PRODUCT, $or: [{ name: rx }, { sku: rx }, { tags: rx }] })
      .select("name slug images category categoryPath sellingPrice discountPrice")
      .sort({ soldCount: -1 })
      .limit(6)
      .lean(),
    Category.find({ isPublished: true, name: rx }).select("name slug").limit(4).lean(),
  ]);
  return {
    products: products.map((p) => ({ name: p.name, slug: p.slug, image: image(p), price: effectiveBasePrice(p) })),
    categories: categories.map((c) => ({ name: c.name, slug: c.slug })),
  };
}
