import type { Metadata } from "next";
import { ProductListing } from "@/components/store/listing";

export const metadata: Metadata = { title: "All Products", description: "Browse electronics, appliances, cookware and household products at MantraSphere Mart." };

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const sp = await searchParams;
  const flag = sp.flag;
  const title = flag === "featured" ? "Featured Products" : flag === "trending" ? "Trending Now" : flag === "new" ? "New Arrivals" : sp.onSale ? "Special Offers" : undefined;
  return <ProductListing basePath="/products" searchParams={sp} title={title} />;
}
