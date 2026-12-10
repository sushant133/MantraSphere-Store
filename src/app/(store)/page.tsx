import Link from "next/link";
import { Suspense } from "react";
import { Truck, ShieldCheck, RotateCcw, CreditCard, Zap, Quote } from "lucide-react";
import { connectDB } from "@/lib/db";
import { Brand, Review, Category } from "@/models/catalog";
import { User } from "@/models/user";
import { availablePaymentMethods, getSettings, type HomepageSection } from "@/services/settings";
import { getLiveBanners, getLiveFlashSales, getLivePromotions } from "@/services/promotions";
import { productsByFilter, productsByIds, listProducts } from "@/services/catalog";
import { getCustomer } from "@/lib/auth/session";
import { HERO_INTERVAL, pickHeroSlides, type Slide } from "@/lib/hero";
import { HeroSlider } from "@/components/store/hero-slider";
import { ProductCard, ProductGrid, SectionHeading, ProductGridSkeleton } from "@/components/store/product-card";
import { Countdown } from "@/components/store/client-bits";
import { RecentlyViewedStrip } from "@/components/store/recently-viewed";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { Stars } from "@/components/shared/misc";

export default async function HomePage() {
  const settings = await getSettings();
  const sections = settings.homepageSections.filter((s) => s.enabled);
  const topPromo = await getLiveBanners("top_promo");
  return (
    <div className="pb-6">
      {topPromo[0] && (
        <Link href={topPromo[0].link ?? "#"} className="block bg-navy-700 text-center text-sm font-medium text-white">
          <div className="container-x py-2">
            {topPromo[0].heading} {topPromo[0].subheading && <span className="text-brand">— {topPromo[0].subheading}</span>}
          </div>
        </Link>
      )}
      {sections.map((s) => (
        <Suspense key={s.key} fallback={<div className="container-x py-8"><ProductGridSkeleton count={4} /></div>}>
          <Section section={s} />
        </Suspense>
      ))}
    </div>
  );
}

async function Section({ section }: { section: HomepageSection }) {
  const limit = section.limit || 8;
  switch (section.key) {
    case "hero":
      return <Hero />;
    case "categories":
      return <Categories title={section.title} limit={limit} />;
    case "flash_sale":
      return <FlashSaleSection title={section.title} limit={limit} />;
    case "festival_offers":
      return <FestivalOffers title={section.title} limit={limit} />;
    case "featured":
      return <ProductRow title={section.title} href="/products?flag=featured" filter={{ isFeatured: true }} sort={{ updatedAt: -1 }} limit={limit} />;
    case "best_sellers":
      return <ProductRow title={section.title} href="/products?sort=popular" filter={{}} sort={{ isBestSeller: -1, soldCount: -1 }} limit={limit} />;
    case "new_arrivals":
      return <ProductRow title={section.title} href="/products?sort=newest" filter={{}} sort={{ isNewArrival: -1, createdAt: -1 }} limit={limit} />;
    case "trending":
      return <ProductRow title={section.title} href="/products?flag=trending" filter={{ isTrending: true }} sort={{ viewCount: -1 }} limit={limit} />;
    case "special_offers":
      return <SpecialOffers title={section.title} limit={limit} />;
    case "brands":
      return <Brands title={section.title} limit={limit} />;
    case "recommended":
      return <Recommended title={section.title} limit={limit} />;
    case "recently_viewed":
      return <RecentlyViewedStrip title={section.title} />;
    case "reviews":
      return <Reviews title={section.title} limit={limit} />;
    case "newsletter":
      return <Newsletter />;
    default:
      return null;
  }
}

function toSlide(b: Awaited<ReturnType<typeof getLiveBanners>>[number]): Slide {
  return {
    id: String(b._id),
    heading: b.heading,
    subheading: b.subheading ?? undefined,
    description: b.description ?? undefined,
    buttonText: b.buttonText ?? undefined,
    link: b.link ?? undefined,
    desktopImage: b.desktopImage ?? undefined,
    mobileImage: b.mobileImage ?? undefined,
    theme: b.theme ?? "navy",
    showText: b.showText !== false,
  };
}

async function Hero() {
  const [settings, banners, defaults, promos] = await Promise.all([getSettings(), getLiveBanners("hero"), getLiveBanners("hero_default"), getLivePromotions()]);
  const campaigns: Slide[] = promos
    .filter((x) => x.showOnHomepage && (x.desktopBanner || x.kind === "festival"))
    .slice(0, 3)
    .map((p) => ({
      id: `promo-${p._id}`,
      heading: p.name,
      subheading: p.description?.slice(0, 120) ?? undefined,
      buttonText: "Shop the offer",
      link: `/offers/${p.slug}`,
      desktopImage: p.desktopBanner ?? p.bannerImage ?? undefined,
      mobileImage: p.mobileBanner ?? undefined,
      theme: "orange",
    }));
  const slides = pickHeroSlides(settings.hero?.mode ?? "auto", [...banners.map(toSlide), ...campaigns], defaults.map(toSlide));
  const methods = availablePaymentMethods(settings).map((m) => (m.id === "cod" ? "COD" : m.label));
  const usps = [
    { icon: Truck, t: "Nationwide delivery", d: "All 7 provinces" },
    { icon: ShieldCheck, t: "Genuine products", d: "Official warranty" },
    { icon: RotateCcw, t: "Easy returns", d: "7-day return window" },
    { icon: CreditCard, t: "Secure payments", d: methods.slice(0, 3).join(", ") || "Safe checkout" },
  ];
  return (
    <section className="container-x pt-4 sm:pt-6">
      <HeroSlider slides={slides} autoplay={settings.hero?.autoplay ?? true} intervalSeconds={settings.hero?.intervalSeconds ?? HERO_INTERVAL.default} />
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {usps.map(({ icon: Icon, t, d }) => (
          <div key={t} className="flex items-center gap-3 rounded-xl border bg-white p-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand">
              <Icon className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-navy">{t}</p>
              <p className="text-xs text-muted-foreground">{d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

async function Categories({ title, limit }: { title: string; limit: number }) {
  await connectDB();
  const cats = await Category.find({ isPublished: true, parent: null }).sort({ isFeatured: -1, order: 1 }).limit(limit).lean();
  if (!cats.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} />
      <div className="grid grid-cols-4 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {cats.map((c) => (
          <Link key={String(c._id)} href={`/category/${c.slug}`} className="group flex flex-col items-center gap-2 rounded-2xl bg-white p-3 text-center ring-1 ring-navy/8 transition hover:-translate-y-0.5 hover:ring-brand">
            <span className="grid aspect-square w-full place-items-center overflow-hidden rounded-xl bg-navy-50">
              {c.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.image} alt="" className="size-full object-cover" />
              ) : (
                <span className="text-2xl font-bold text-navy/50 group-hover:text-brand">{c.name.charAt(0)}</span>
              )}
            </span>
            <span className="line-clamp-2 text-xs font-medium text-navy sm:text-sm">{c.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function FlashSaleSection({ title, limit }: { title: string; limit: number }) {
  const sales = await getLiveFlashSales();
  const sale = sales[0];
  if (!sale) return null;
  const ids = (sale.items ?? []).filter((i) => i.remaining > 0).map((i) => String(i.product));
  const products = await productsByIds(ids, limit);
  if (!products.length) return null;
  return (
    <section className="container-x py-8">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-brand to-brand-600 p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 text-white">
          <div className="flex items-center gap-3">
            <Zap className="size-8 fill-white" />
            <div>
              <h2 className="text-xl font-extrabold sm:text-2xl">{title}: {sale.name}</h2>
              <p className="text-sm text-white/85">Limited stock at special prices — ends in</p>
            </div>
          </div>
          <Countdown endsAt={String(sale.endsAt)} />
          <Link href="/flash-sale" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand hover:bg-navy hover:text-white">
            View all
          </Link>
        </div>
        <div className="scrollbar-none -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
          {products.map((p) => (
            <ProductCard key={p.id} p={p} className="w-44 shrink-0 snap-start sm:w-56" />
          ))}
        </div>
      </div>
    </section>
  );
}

async function FestivalOffers({ title, limit }: { title: string; limit: number }) {
  const promos = (await getLivePromotions()).filter((p) => p.showOnHomepage && (p.kind === "festival" || p.kind === "special")).slice(0, limit);
  if (!promos.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} href="/offers" />
      <div className="grid gap-4 md:grid-cols-3">
        {promos.map((p) => (
          <Link key={String(p._id)} href={`/offers/${p.slug}`} className="group relative overflow-hidden rounded-2xl bg-navy p-6 text-white">
            {(p.bannerImage || p.desktopBanner) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={(p.bannerImage || p.desktopBanner)!} alt="" className="absolute inset-0 size-full object-cover opacity-40 transition group-hover:scale-105" />
            )}
            <div className="relative">
              {p.festivalName && <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold">{p.festivalName}</span>}
              <h3 className="mt-3 text-xl font-bold">{p.name}</h3>
              <p className="mt-1 line-clamp-2 text-sm text-white/80">{p.description}</p>
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="font-semibold text-brand">
                  {p.discountType === "percentage" ? `Up to ${p.discountValue}% off` : p.discountType === "fixed" ? `Rs. ${p.discountValue} off` : p.discountType === "free_delivery" ? "Free delivery" : p.discountType === "bogo" ? "Buy 1 Get 1" : "Special deal"}
                </span>
                <span className="text-xs text-white/70">
                  Ends in <Countdown endsAt={String(p.endsAt)} compact />
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function ProductRow({ title, href, filter, sort, limit }: { title: string; href: string; filter: Record<string, unknown>; sort: Record<string, 1 | -1>; limit: number }) {
  const products = await productsByFilter(filter, sort, limit);
  if (!products.length) return null;
  const mid = await getLiveBanners("mid_page");
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} href={href} />
      <ProductGrid products={products} />
      {title && mid.length > 0 && href.includes("featured") && (
        <Link href={mid[0].link ?? "#"} className="mt-8 block overflow-hidden rounded-2xl bg-navy p-6 text-white sm:p-10">
          <p className="text-2xl font-bold">{mid[0].heading}</p>
          {mid[0].subheading && <p className="mt-1 text-white/80">{mid[0].subheading}</p>}
        </Link>
      )}
    </section>
  );
}

async function SpecialOffers({ title, limit }: { title: string; limit: number }) {
  const res = await listProducts({ onSale: true, perPage: limit, sort: "popular" });
  if (!res.items.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} href="/products?onSale=1" />
      <ProductGrid products={res.items} />
    </section>
  );
}

async function Brands({ title, limit }: { title: string; limit: number }) {
  await connectDB();
  const brands = await Brand.find({ isActive: true }).sort({ isFeatured: -1, name: 1 }).limit(limit).lean();
  if (!brands.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {brands.map((b) => (
          <Link key={String(b._id)} href={`/brands/${b.slug}`} className="grid h-20 place-items-center rounded-xl bg-white px-4 ring-1 ring-navy/8 transition hover:ring-brand">
            {b.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo} alt={b.name} className="max-h-10 object-contain grayscale transition hover:grayscale-0" />
            ) : (
              <span className="text-base font-bold tracking-wide text-navy">{b.name}</span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

async function Recommended({ title, limit }: { title: string; limit: number }) {
  const customer = await getCustomer();
  let products: Awaited<ReturnType<typeof productsByFilter>> = [];
  if (customer) {
    await connectDB();
    const u = await User.findById(customer.id).select("recentlyViewed").populate<{ recentlyViewed: { product: { categoryPath: unknown[]; _id: unknown } | null }[] }>("recentlyViewed.product", "categoryPath").lean();
    const cats = [...new Set((u?.recentlyViewed ?? []).flatMap((r) => (r.product?.categoryPath ?? []).slice(-1).map(String)))].slice(0, 5);
    const seen = (u?.recentlyViewed ?? []).map((r) => r.product?._id).filter(Boolean);
    if (cats.length) products = await productsByFilter({ categoryPath: { $in: cats }, _id: { $nin: seen } }, { ratingAvg: -1, soldCount: -1 }, limit);
  }
  if (!products.length) products = await productsByFilter({}, { ratingAvg: -1, soldCount: -1 }, limit);
  if (!products.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} subtitle={customer ? "Based on what you've been browsing" : "Top rated by our customers"} />
      <ProductGrid products={products} />
    </section>
  );
}

async function Reviews({ title, limit }: { title: string; limit: number }) {
  await connectDB();
  const reviews = await Review.find({ status: "approved", $or: [{ showOnHomepage: true }, { rating: { $gte: 4 } }] })
    .sort({ showOnHomepage: -1, createdAt: -1 })
    .limit(limit)
    .populate<{ user: { name: string } | null }>("user", "name")
    .populate<{ product: { name: string; slug: string } | null }>("product", "name slug")
    .lean();
  if (!reviews.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} />
      <div className="grid gap-4 md:grid-cols-3">
        {reviews.map((r) => (
          <figure key={String(r._id)} className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
            <Quote className="size-6 text-brand" />
            <Stars value={r.rating} className="mt-2" />
            {r.title && <p className="mt-2 font-semibold text-navy">{r.title}</p>}
            <blockquote className="mt-1 line-clamp-4 text-sm text-muted-foreground">{r.comment}</blockquote>
            <figcaption className="mt-3 text-xs">
              <span className="font-semibold text-navy">{r.user?.name?.split(" ")[0] ?? "Customer"}</span>
              {r.verifiedPurchase && <span className="ml-1 text-emerald-600">• Verified purchase</span>}
              {r.product && (
                <Link href={`/products/${r.product.slug}`} className="mt-0.5 block truncate text-muted-foreground hover:text-brand">
                  {r.product.name}
                </Link>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Newsletter() {
  return (
    <section className="container-x py-8">
      <div className="flex flex-col items-center gap-5 rounded-2xl bg-navy px-6 py-10 text-center text-white sm:px-12 lg:flex-row lg:text-left">
        <div className="flex-1">
          <h2 className="text-2xl font-bold">Get festival deals first</h2>
          <p className="mt-1 text-white/75">Subscribe for Dashain, Tihar and flash sale alerts. No spam — unsubscribe anytime.</p>
        </div>
        <NewsletterForm />
      </div>
    </section>
  );
}
