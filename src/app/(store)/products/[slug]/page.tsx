import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Truck, ShieldCheck, RotateCcw, BadgeCheck } from "lucide-react";
import { connectDB } from "@/lib/db";
import { Product, Review, Category } from "@/models/catalog";
import { Wishlist } from "@/models/customer";
import { getCustomer } from "@/lib/auth/session";
import { priceProduct } from "@/lib/pricing";
import { pricingContext, productImageResolver, effectiveBasePrice, totalStock, productsByFilter, PUBLIC_PRODUCT } from "@/services/catalog";
import { getSettings } from "@/services/settings";
import { ProductGallery } from "@/components/store/product-gallery";
import { BuyBox, type BuyVariant } from "@/components/store/buy-box";
import { ReviewForm } from "@/components/store/review-form";
import { ProductGrid, SectionHeading } from "@/components/store/product-card";
import { TrackView } from "@/components/store/client-bits";
import { RecentlyViewedStrip } from "@/components/store/recently-viewed";
import { Stars } from "@/components/shared/misc";
import { formatDate } from "@/lib/format";

async function load(slug: string) {
  await connectDB();
  return Product.findOne({ slug, ...PUBLIC_PRODUCT }).populate<{ brand: { _id: unknown; name: string; slug: string } | null }>("brand", "name slug").lean();
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) return { title: "Product not found" };
  const description = p.seo?.description || p.shortDescription || p.description?.slice(0, 160) || undefined;
  return {
    title: p.seo?.title || p.name,
    description,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { title: p.name, description, images: p.images?.[0]?.url ? [{ url: p.images[0].url }] : undefined, type: "website" },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) notFound();
  const [customer, settings, { promos, flashMap }] = await Promise.all([getCustomer(), getSettings(), pricingContext()]);
  const id = String(p._id);
  const brandId = p.brand ? String(p.brand._id) : null;
  const categoryPath = (p.categoryPath ?? []).map(String);
  // Promotions flagged "hide on product pages" still price the cart, but we don't advertise them here.
  const visiblePromos = promos;
  const flash = flashMap.get(id);
  const base = effectiveBasePrice(p);
  const priced = priceProduct({ id, categoryPath, brand: brandId, basePrice: base }, visiblePromos, flash);

  const variants: BuyVariant[] = (p.variants ?? [])
    .filter((v) => v.isActive !== false)
    .map((v) => {
      const vb = effectiveBasePrice(p, v.price);
      const vp = priceProduct({ id, categoryPath, brand: brandId, basePrice: vb }, visiblePromos, flash);
      return { id: String(v._id), color: v.color ?? undefined, size: v.size ?? undefined, stock: v.stock, regularPrice: Math.max(p.regularPrice, vb), finalPrice: vp.finalPrice, label: vp.label };
    });

  const [reviews, wishlist, related, crumbs, canReview] = await Promise.all([
    Review.find({ product: p._id, status: "approved" }).sort({ createdAt: -1 }).limit(20).populate<{ user: { name: string } | null }>("user", "name").lean(),
    customer ? Wishlist.exists({ user: customer.id, products: p._id }) : null,
    productsByFilter({ _id: { $ne: p._id }, category: p.category }, { soldCount: -1 }, 8),
    Category.find({ _id: { $in: p.categoryPath ?? [] } }).select("name slug").lean(),
    customer ? Review.exists({ product: p._id, user: customer.id }).then((r) => !r) : false,
  ]);
  const orderedCrumbs = categoryPath.map((cid) => crumbs.find((c) => String(c._id) === cid)).filter(Boolean) as { name: string; slug: string }[];
  const stock = totalStock(p);
  const stockPhoto = (await productImageResolver())(p);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku,
    image: p.images?.map((i) => i.url),
    description: p.shortDescription || p.description?.slice(0, 500),
    brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "NPR",
      price: priced.finalPrice,
      availability: stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${process.env.APP_URL ?? ""}/products/${p.slug}`,
    },
    ...(p.ratingCount ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.ratingAvg, reviewCount: p.ratingCount } } : {}),
  };

  return (
    <div className="container-x py-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <TrackView productId={id} />
      <nav className="mb-4 flex flex-wrap gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-brand">Home</Link>
        {orderedCrumbs.map((c) => (
          <span key={c.slug}>
            / <Link href={`/category/${c.slug}`} className="hover:text-brand">{c.name}</Link>
          </span>
        ))}
        <span>/ <span className="text-foreground">{p.name}</span></span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <ProductGallery images={p.images?.length ? p.images : stockPhoto ? [{ url: stockPhoto }] : []} name={p.name} />
        <div>
          {p.brand && (
            <Link href={`/brands/${p.brand.slug}`} className="text-xs font-semibold uppercase tracking-wide text-brand hover:underline">
              {p.brand.name}
            </Link>
          )}
          <h1 className="mt-1 text-2xl font-bold leading-tight text-navy sm:text-3xl">{p.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {p.ratingCount ? (
              <a href="#reviews" className="flex items-center gap-1 hover:text-brand">
                <Stars value={p.ratingAvg ?? 0} /> {p.ratingAvg?.toFixed(1)} ({p.ratingCount} reviews)
              </a>
            ) : (
              <span>No reviews yet</span>
            )}
            <span>SKU: {p.sku}</span>
          </div>
          {p.shortDescription && <p className="mt-4 text-sm leading-relaxed text-foreground/80">{p.shortDescription}</p>}
          <div className="mt-5 rounded-2xl bg-white p-5 ring-1 ring-navy/8">
            <BuyBox
              productId={id}
              hasVariants={!!p.hasVariants && variants.length > 0}
              variants={variants}
              stock={p.stock}
              regularPrice={Math.max(p.regularPrice, base)}
              finalPrice={priced.finalPrice}
              discountLabel={priced.label}
              flashEndsAt={priced.flashSaleId ? flash?.endsAt : undefined}
              flashRemaining={priced.flashSaleId ? flash?.remaining : undefined}
              wishlisted={!!wishlist}
              defaultEmail={customer?.email}
            />
          </div>
          <ul className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <li className="flex gap-2">
              <Truck className="size-5 shrink-0 text-brand" />
              <span>{p.deliveryInfo || `Delivery in ${settings.shipping?.estimatedDays ?? "2-5 business days"}. Charges calculated at checkout by location.`}</span>
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="size-5 shrink-0 text-brand" />
              <span>{p.warranty || "Genuine product with manufacturer warranty where applicable."}</span>
            </li>
            <li className="flex gap-2">
              <RotateCcw className="size-5 shrink-0 text-brand" />
              <span>
                7-day returns. <Link href="/pages/return-refund-policy" className="underline">Policy</Link>
              </span>
            </li>
            <li className="flex gap-2">
              <BadgeCheck className="size-5 shrink-0 text-brand" />
              <span>Cash on delivery available</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl bg-white p-6 ring-1 ring-navy/8 lg:col-span-2">
          <h2 className="text-lg font-bold text-navy">Description</h2>
          <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/85">{p.description || "No description provided."}</div>
        </section>
        <section className="rounded-2xl bg-white p-6 ring-1 ring-navy/8">
          <h2 className="text-lg font-bold text-navy">Specifications</h2>
          {p.specifications?.length ? (
            <dl className="mt-3 divide-y text-sm">
              {p.specifications.map((s, i) => (
                <div key={i} className="grid grid-cols-2 gap-3 py-2">
                  <dt className="text-muted-foreground">{s.key}</dt>
                  <dd className="font-medium">{s.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No specifications listed.</p>
          )}
        </section>
      </div>

      <section id="reviews" className="mt-6 rounded-2xl bg-white p-6 ring-1 ring-navy/8">
        <h2 className="text-lg font-bold text-navy">Ratings & Reviews</h2>
        <div className="mt-4 grid gap-8 lg:grid-cols-3">
          <div>
            <p className="text-4xl font-bold text-navy">{(p.ratingAvg ?? 0).toFixed(1)}</p>
            <Stars value={p.ratingAvg ?? 0} />
            <p className="text-sm text-muted-foreground">{p.ratingCount ?? 0} reviews</p>
            <div className="mt-4">
              {customer ? (
                canReview ? (
                  <ReviewForm productId={id} />
                ) : (
                  <p className="text-sm text-muted-foreground">Thanks — you&apos;ve already reviewed this product.</p>
                )
              ) : (
                <Link href={`/login?next=/products/${p.slug}%23reviews`} className="text-sm font-semibold text-brand hover:underline">
                  Log in to write a review
                </Link>
              )}
            </div>
          </div>
          <div className="space-y-5 lg:col-span-2">
            {reviews.length === 0 && <p className="text-sm text-muted-foreground">Be the first to review this product.</p>}
            {reviews.map((r) => (
              <article key={String(r._id)} className="border-b pb-4 last:border-0">
                <div className="flex items-center gap-2">
                  <Stars value={r.rating} />
                  {r.title && <span className="font-semibold">{r.title}</span>}
                </div>
                <p className="mt-1 text-sm text-foreground/85">{r.comment}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.user?.name ?? "Customer"} · {formatDate(r.createdAt)} {r.verifiedPurchase && <span className="text-emerald-600">· Verified purchase</span>}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-10">
          <SectionHeading title="Related products" />
          <ProductGrid products={related} />
        </section>
      )}
      <RecentlyViewedStrip exclude={id} />
    </div>
  );
}
