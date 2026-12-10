import type { Metadata } from "next";
import { ProductListing } from "@/components/store/listing";

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const { q } = await searchParams;
  return { title: q ? `Search: ${q}` : "Search", robots: { index: false } };
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  return <ProductListing basePath="/search" searchParams={await searchParams} />;
}
