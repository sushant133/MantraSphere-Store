import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Building2, Clock, Mail, MapPin, MessageCircle, Phone, Store, Timer, type LucideIcon } from "lucide-react";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { getCustomer } from "@/lib/auth/session";
import { getSettings } from "@/services/settings";
import { contactInfo, defaultContactFaqs, getCmsPage } from "@/services/support";
import { parseMapEmbed, telUrl, whatsappUrl } from "@/lib/contact";
import { ContactForm } from "@/components/store/contact-form";
import { FaqList, RichText } from "@/components/store/rich-text";
import { SocialLinks } from "@/components/store/social-links";

const SLUG = "contact-us";

export async function generateMetadata(): Promise<Metadata> {
  const p = await getCmsPage(SLUG);
  return p ? { title: p.seo?.title || p.title, description: p.seo?.description || p.body.slice(0, 160) } : { title: "Page not found" };
}

export default async function ContactPage() {
  const page = await getCmsPage(SLUG);
  if (!page) notFound();
  const [s, customer] = await Promise.all([getSettings(), getCustomer()]);
  const info = contactInfo(s);
  const faqs = page.faqs.length ? page.faqs.slice(0, 6) : await defaultContactFaqs(s);
  const whatsapp = whatsappUrl(s.contact?.whatsapp);
  const mapEmbed = s.contact?.mapEmbed ? parseMapEmbed(s.contact.mapEmbed) : null;
  const mapUrl = s.contact?.mapUrl;
  await connectDB();
  const me = customer ? await User.findById(customer.id).select("name email phone").lean() : null;

  const options = [
    !info.isSample && info.phone && { icon: Phone, title: "Call us", text: info.phone, href: telUrl(info.phone) },
    !info.isSample && info.email && { icon: Mail, title: "Email support", text: info.email, href: `mailto:${info.email}` },
    whatsapp && { icon: MessageCircle, title: "WhatsApp", text: "Chat with our team", href: whatsapp, external: true },
    mapUrl && { icon: MapPin, title: "Visit us", text: "Open in Google Maps", href: mapUrl, external: true },
  ].filter((o) => !!o) as { icon: LucideIcon; title: string; text: string; href: string; external?: boolean }[];

  return (
    <div className="container-x space-y-10 py-8 sm:py-10">
      <header className="max-w-2xl">
        <h1 className="text-3xl font-bold text-navy sm:text-4xl">{page.title}</h1>
        <div className="mt-3">
          <RichText text={page.body} />
        </div>
      </header>

      {options.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:flex">
          {options.map(({ icon: Icon, title, text, href, external }) => (
            <li key={title} className="min-w-0 lg:flex-1">
              <a href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="flex h-full items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-navy/8 transition hover:ring-brand">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-navy">{title}</span>
                  <span className="block break-words text-sm text-muted-foreground">{text}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="form-title" className="relative overflow-hidden rounded-2xl bg-white p-5 ring-1 ring-navy/8 sm:p-8">
          <h2 id="form-title" className="text-xl font-bold text-navy">Send us a message</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Fields marked * are required.</p>
          <ContactForm initial={me ? { name: me.name, email: me.email, phone: me.phone ?? undefined } : undefined} responseTime={s.contact?.responseTime} />
        </section>

        <div className="space-y-6">
          <section aria-labelledby="info-title" className="rounded-2xl bg-white p-5 ring-1 ring-navy/8 sm:p-6">
            <h2 id="info-title" className="text-lg font-bold text-navy">Contact information</h2>
            {info.isSample && <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">Demo website: the phone, email and address below are placeholders, not real contact details.</p>}
            <dl className="mt-4 space-y-4 text-sm">
              <Detail icon={Store} label="Business name" value={s.storeName} />
              <Detail icon={Building2} label="Company" value={s.company?.name} />
              <Detail icon={Phone} label="Customer support phone" value={info.phone} />
              <Detail icon={Mail} label="Customer support email" value={info.email} />
              <Detail icon={MapPin} label="Business address" value={info.address} />
            </dl>
            <SocialLinks social={s.social} heading="Connect with us" className="mt-5 border-t pt-5" />
          </section>

          <section id="support" aria-labelledby="support-title" className="scroll-mt-48 rounded-2xl bg-navy p-5 text-white sm:p-6">
            <h2 id="support-title" className="text-lg font-bold">Customer support</h2>
            <p className="mt-2 text-sm text-white/80">{s.contact?.supportNote ?? "Have your order number ready if you are contacting us about an order. It helps us find it faster."}</p>
            <dl className="mt-4 space-y-4 text-sm">
              <Detail dark icon={Clock} label="Operating hours" value={info.hours} />
              <Detail dark icon={Timer} label="Expected response time" value={s.contact?.responseTime} />
            </dl>
            <Link href="/track-order" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
              Track an order <ArrowRight className="size-4" />
            </Link>
          </section>
        </div>
      </div>

      {mapEmbed && (
        <section aria-label="Our location" className="overflow-hidden rounded-2xl ring-1 ring-navy/8">
          <iframe src={mapEmbed} title={`Map showing ${s.storeName}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className="h-80 w-full border-0 bg-surface" />
        </section>
      )}

      <section aria-labelledby="faq-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 id="faq-title" className="text-xl font-bold text-navy">Frequently asked questions</h2>
          <Link href="/pages/faq" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
            View all FAQs <ArrowRight className="size-4" />
          </Link>
        </div>
        <FaqList faqs={faqs} />
      </section>
    </div>
  );
}

function Detail({ icon: Icon, label, value, dark }: { icon: LucideIcon; label: string; value?: string; dark?: boolean }) {
  if (!value) return null;
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-brand" />
      <div className="min-w-0">
        <dt className={dark ? "text-white/70" : "text-muted-foreground"}>{label}</dt>
        <dd className="whitespace-pre-line break-words font-medium">{value}</dd>
      </div>
    </div>
  );
}
