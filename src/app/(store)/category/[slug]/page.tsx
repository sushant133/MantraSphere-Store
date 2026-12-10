import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { Category } from "@/models/catalog";
import { ProductListing } from "@/components/store/listing";
import { getLiveBanners } from "@/services/promotions";
import { PromoBanner } from "@/components/store/promo-banner";

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  await connectDB();
  const c = await Category.findOne({ slug, isPublished: true }).lean();
  if (!c) return { title: "Category not found" };
  return { title: c.seo?.title || c.name, description: c.seo?.description || c.description || `Shop ${c.name} online in Nepal at MantraSphere Mart.` };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  await connectDB();
  const exists = await Category.exists({ slug, isPublished: true });
  if (!exists) notFound();
  const banners = await getLiveBanners("category");
  return (
    <>
      {banners[0] && (
        <div className="container-x pt-6">
          <PromoBanner banner={banners[0]} className="sm:p-8" />
        </div>
      )}
      <ProductListing basePath={`/category/${slug}`} category={slug} searchParams={await searchParams} />
    </>
  );
}
