import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCmsPage, getShippingZones } from "@/services/support";
import { getSettings } from "@/services/settings";
import { formatDate, formatNPR } from "@/lib/format";
import { FaqList, RichText } from "@/components/store/rich-text";

export async function generateMetadata({ params }: PageProps<"/pages/[slug]">): Promise<Metadata> {
  const p = await getCmsPage((await params).slug);
  return p ? { title: p.seo?.title || p.title, description: p.seo?.description || p.body.slice(0, 160) } : { title: "Page not found" };
}

export default async function CmsPageView({ params }: PageProps<"/pages/[slug]">) {
  const { slug } = await params;
  const page = await getCmsPage(slug);
  if (!page) notFound();
  return (
    <div className="container-x max-w-3xl py-10">
      <article className="rounded-2xl bg-white p-6 ring-1 ring-navy/8 sm:p-10">
        <h1 className="text-3xl font-bold text-navy">{page.title}</h1>
        {page.updatedAt && <p className="mt-1 text-xs text-muted-foreground">Last updated {formatDate(page.updatedAt)}</p>}
        <div className="mt-6">
          <RichText text={page.body} />
        </div>
        {slug === "shipping-information" && <DeliveryRates />}
        {page.faqs.length > 0 && (
          <div className="mt-8">
            <FaqList faqs={page.faqs} />
          </div>
        )}
      </article>
    </div>
  );
}

/** Live fees and times from the Shipping & Delivery settings. */
async function DeliveryRates() {
  const [zones, s] = await Promise.all([getShippingZones(), getSettings()]);
  const rows = zones.length
    ? zones.map((z) => ({ id: String(z._id), name: z.name, fee: z.fee, freeAbove: z.freeAbove, time: z.estimatedDays }))
    : [{ id: "default", name: "All of Nepal", fee: s.shipping?.defaultFee ?? 0, freeAbove: s.shipping?.freeShippingAbove, time: s.shipping?.estimatedDays }];
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-bold text-navy">Delivery fees and times</h2>
      <ul className="divide-y rounded-xl ring-1 ring-navy/10">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4 text-sm">
            <div>
              <p className="font-semibold text-navy">{r.name}</p>
              {r.time && <p className="text-muted-foreground">{r.time}</p>}
            </div>
            <div className="sm:text-right">
              <p className="font-semibold">{r.fee ? formatNPR(r.fee) : "Free delivery"}</p>
              {!!r.freeAbove && !!r.fee && <p className="text-muted-foreground">Free above {formatNPR(r.freeAbove)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
