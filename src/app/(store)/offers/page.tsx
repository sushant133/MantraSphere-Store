import type { Metadata } from "next";
import Link from "next/link";
import { Tag } from "lucide-react";
import { getLivePromotions } from "@/services/promotions";
import { Countdown } from "@/components/store/client-bits";
import { EmptyState } from "@/components/shared/misc";
import { offerHeadline } from "@/lib/offers";

export const metadata: Metadata = { title: "Offers & Festival Deals", description: "Dashain, Tihar and seasonal offers at MantraSphere Mart." };

export default async function OffersPage() {
  const promos = await getLivePromotions();
  return (
    <div className="container-x py-6">
      <h1 className="text-2xl font-bold text-navy sm:text-3xl">Offers & Festival Deals</h1>
      <p className="mt-1 text-sm text-muted-foreground">Live campaigns — prices update automatically in your cart.</p>
      {promos.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={Tag} title="No live offers at the moment" description="Check back soon — festival deals are on the way." />
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {promos.map((p) => (
            <Link key={String(p._id)} href={`/offers/${p.slug}`} className="group overflow-hidden rounded-2xl bg-white ring-1 ring-navy/8 transition hover:shadow-lg">
              <div className="relative h-36 bg-gradient-to-br from-navy to-navy-600">
                {(p.bannerImage || p.desktopBanner) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={(p.bannerImage || p.desktopBanner)!} alt="" className="size-full object-cover" />
                )}
                {p.festivalName && <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white">{p.festivalName}</span>}
              </div>
              <div className="p-5">
                <h2 className="text-lg font-bold text-navy group-hover:text-brand">{p.name}</h2>
                <p className="mt-1 font-semibold text-brand">{offerHeadline(p)}</p>
                {p.couponCode && <p className="mt-1 text-xs">Use code <b className="rounded bg-navy-50 px-1.5 py-0.5 text-navy">{p.couponCode}</b></p>}
                {p.minOrderAmount ? <p className="mt-1 text-xs text-muted-foreground">On orders above Rs. {p.minOrderAmount}</p> : null}
                <p className="mt-3 text-xs text-muted-foreground">
                  Ends in <Countdown endsAt={String(p.endsAt)} compact className="font-semibold text-navy" />
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
