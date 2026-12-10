import type { Metadata } from "next";
import Link from "next/link";
import { Zap } from "lucide-react";
import { getLiveFlashSales } from "@/services/promotions";
import { productsByIds } from "@/services/catalog";
import { ProductGrid } from "@/components/store/product-card";
import { Countdown } from "@/components/store/client-bits";
import { EmptyState } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Flash Sale", description: "Limited-time flash deals on electronics and home appliances." };

export default async function FlashSalePage() {
  const sales = await getLiveFlashSales();
  if (!sales.length) {
    return (
      <div className="container-x py-10">
        <EmptyState icon={Zap} title="No flash sale right now" description="Subscribe to our newsletter to hear about the next one first." action={<Link href="/offers" className="rounded-full bg-navy px-5 py-2 text-sm text-white">See current offers</Link>} />
      </div>
    );
  }
  const blocks = await Promise.all(sales.map(async (s) => ({ s, products: await productsByIds((s.items ?? []).map((i) => String(i.product)), 60) })));
  return (
    <div className="container-x space-y-10 py-6">
      {blocks.map(({ s, products }) => (
        <section key={String(s._id)}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-brand to-brand-600 p-5 text-white">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-extrabold"><Zap className="size-6 fill-white" /> {s.name}</h1>
              {s.description && <p className="text-sm text-white/85">{s.description}</p>}
            </div>
            <Countdown endsAt={String(s.endsAt)} />
          </div>
          <ProductGrid products={products} />
        </section>
      ))}
    </div>
  );
}
