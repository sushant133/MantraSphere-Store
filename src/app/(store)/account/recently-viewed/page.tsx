import type { Metadata } from "next";
import { Clock } from "lucide-react";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { requireCustomerPage } from "@/lib/auth/guards";
import { productsByIds } from "@/services/catalog";
import { ProductGrid } from "@/components/store/product-card";
import { EmptyState } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Recently Viewed" };

export default async function RecentlyViewedPage() {
  const me = await requireCustomerPage("/account/recently-viewed");
  await connectDB();
  const u = await User.findById(me.id).select("recentlyViewed").lean();
  const products = await productsByIds((u?.recentlyViewed ?? []).map((r) => String(r.product)), 20);
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-navy">Recently Viewed</h1>
      {products.length ? <ProductGrid products={products} className="lg:grid-cols-3 xl:grid-cols-4" /> : <EmptyState icon={Clock} title="Nothing here yet" description="Products you view will show up here." />}
    </div>
  );
}
