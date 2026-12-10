import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { connectDB } from "@/lib/db";
import { Wishlist } from "@/models/customer";
import { requireCustomerPage } from "@/lib/auth/guards";
import { productsByIds } from "@/services/catalog";
import { ProductGrid } from "@/components/store/product-card";
import { EmptyState } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Wishlist" };

export default async function WishlistPage() {
  const me = await requireCustomerPage("/account/wishlist");
  await connectDB();
  const wl = await Wishlist.findOne({ user: me.id }).lean();
  const ids = (wl?.products ?? []).map(String).reverse();
  const products = await productsByIds(ids, 200);
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-navy">Wishlist ({products.length})</h1>
      {products.length ? (
        <ProductGrid products={products} wishlist={new Set(ids)} className="lg:grid-cols-3 xl:grid-cols-4" />
      ) : (
        <EmptyState icon={Heart} title="Your wishlist is empty" description="Tap the heart on any product to save it for later." action={<Link href="/products" className="rounded-full bg-brand px-5 py-2 text-sm text-white">Browse products</Link>} />
      )}
    </div>
  );
}
