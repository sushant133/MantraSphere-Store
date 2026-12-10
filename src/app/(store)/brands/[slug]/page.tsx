import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { Brand } from "@/models/catalog";
import { ProductListing } from "@/components/store/listing";

export async function generateMetadata({ params }: PageProps<"/brands/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  await connectDB();
  const b = await Brand.findOne({ slug, isActive: true }).lean();
  return { title: b ? `${b.name} products` : "Brand not found" };
}

export default async function BrandPage({ params, searchParams }: PageProps<"/brands/[slug]">) {
  const { slug } = await params;
  await connectDB();
  const b = await Brand.findOne({ slug, isActive: true }).lean();
  if (!b) notFound();
  return <ProductListing basePath={`/brands/${slug}`} fixedBrand={slug} title={b.name} description={b.description ?? undefined} searchParams={await searchParams} />;
}
