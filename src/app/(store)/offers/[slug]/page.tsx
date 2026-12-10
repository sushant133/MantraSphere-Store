import type { Metadata } from "next";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Promotion } from "@/models/marketing";
import { liveFilter } from "@/services/promotions";
import { productsByFilter, productsByIds } from "@/services/catalog";
import { ProductGrid } from "@/components/store/product-card";
import { Countdown } from "@/components/store/client-bits";
import { offerHeadline } from "@/lib/offers";
import { formatDate } from "@/lib/format";

async function load(slug: string) {
  await connectDB();
  return Promotion.findOne({ slug, ...liveFilter() }).lean();
}

export async function generateMetadata({ params }: PageProps<"/offers/[slug]">): Promise<Metadata> {
  const p = await load((await params).slug);
  return p ? { title: p.name, description: p.description?.slice(0, 160) } : { title: "Offer not found" };
}

export default async function OfferPage({ params }: PageProps<"/offers/[slug]">) {
  const p = await load((await params).slug);
  // Expired, unapproved or unpublished campaigns are never shown.
  if (!p) notFound();
  let products;
  const oid = (a: unknown[] | undefined) => (a ?? []).map((x) => new mongoose.Types.ObjectId(String(x)));
  if (p.discountType === "bundle") products = await productsByIds((p.bundleProducts ?? []).map(String), 20);
  else if (p.scope === "products") products = await productsByIds((p.products ?? []).map(String), 60);
  else if (p.scope === "categories") products = await productsByFilter({ categoryPath: { $in: oid(p.categories) } }, { soldCount: -1 }, 60);
  else if (p.scope === "brands") products = await productsByFilter({ brand: { $in: oid(p.brands) } }, { soldCount: -1 }, 60);
  else products = await productsByFilter({}, { soldCount: -1 }, 24);
  return (
    <div className="container-x py-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy to-navy-600 text-white">
        {(p.desktopBanner || p.bannerImage) && (
          <picture className="absolute inset-0">
            {p.mobileBanner && <source media="(max-width: 640px)" srcSet={p.mobileBanner} />}
            <img src={(p.desktopBanner || p.bannerImage)!} alt="" className="size-full object-cover opacity-40" />
          </picture>
        )}
        <div className="relative p-6 sm:p-10">
          {p.festivalName && <span className="rounded-full bg-brand px-3 py-1 text-xs font-semibold">{p.festivalName}</span>}
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{p.name}</h1>
          <p className="mt-2 text-xl font-semibold text-brand">{offerHeadline(p)}</p>
          {p.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-white/85">{p.description}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm">
            <Countdown endsAt={String(p.endsAt)} />
            <span className="text-white/70">Valid {formatDate(p.startsAt, true)} – {formatDate(p.endsAt, true)}</span>
          </div>
          <ul className="mt-4 space-y-0.5 text-xs text-white/70">
            {p.minOrderAmount ? <li>Minimum order: Rs. {p.minOrderAmount}</li> : null}
            {p.maxDiscount ? <li>Maximum discount: Rs. {p.maxDiscount}</li> : null}
            {p.couponCode && <li>Apply code <b className="text-white">{p.couponCode}</b> at checkout</li>}
            {!p.combinableWithCoupons && <li>Cannot be combined with other coupons</li>}
          </ul>
        </div>
      </section>
      <h2 className="mb-4 mt-8 text-xl font-bold text-navy">Products in this offer</h2>
      <ProductGrid products={products} />
    </div>
  );
}
