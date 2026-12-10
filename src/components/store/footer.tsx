import Link from "next/link";
import { Banknote, Clock, Landmark, Mail, MapPin, Phone } from "lucide-react";
import { availablePaymentMethods, getSettings } from "@/services/settings";
import { getCategoryTree } from "@/services/catalog";
import { contactInfo } from "@/services/support";
import { telUrl } from "@/lib/contact";
import { HELP_LINKS } from "@/lib/store-nav";
import { Logo } from "@/components/shared/misc";
import { SocialLinks } from "./social-links";

type MethodId = ReturnType<typeof availablePaymentMethods>[number]["id"];
const PAYMENT_MARKS: Record<MethodId, React.ReactNode> = {
  cod: <><Banknote className="size-4 text-emerald-600" /> Cash on Delivery</>,
  bank_transfer: <><Landmark className="size-4 text-navy-600" /> Bank Transfer</>,
  esewa: <span className="font-extrabold text-[#3f8f2c]">eSewa</span>,
  khalti: <span className="font-extrabold text-[#5c2d91]">Khalti</span>,
  fonepay: <span className="font-extrabold text-[#c8202f]">Fonepay</span>,
};

const LEGAL = [
  ["/pages/privacy-policy", "Privacy Policy"],
  ["/pages/terms-and-conditions", "Terms & Conditions"],
  ["/pages/return-refund-policy", "Return Policy"],
] as const;

export async function StoreFooter() {
  const [s, tree] = await Promise.all([getSettings(), getCategoryTree()]);
  const info = contactInfo(s);
  const methods = availablePaymentMethods(s);
  const row = "flex gap-2.5";
  const icon = "mt-0.5 size-4 shrink-0 text-brand";

  return (
    <footer className="mt-16 bg-navy text-white/75">
      <div className="container-x grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1.3fr]">
        <div className="col-span-2 lg:col-span-1">
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed">
            {s.footer?.about ?? `${s.storeName} offers electronics, appliances, cookware and household essentials to homes across Nepal.`}
          </p>
          {s.company?.name && s.company.name !== s.storeName && <p className="mt-3 text-sm">A {s.company.name} business.</p>}
          <SocialLinks dark social={s.social} heading="Follow Us" className="mt-6" />
        </div>

        <LinkColumn
          title="Quick Links"
          links={[
            ["/products", "All Products"],
            ["/offers", "Offers"],
            ["/flash-sale", "Flash Sale"],
            ["/compare", "Compare Products"],
            ["/account", "My Account"],
            ["/pages/about-us", "About Us"],
          ]}
        />
        <LinkColumn title="Shop" links={tree.slice(0, 6).map((c) => [`/category/${c.slug}`, c.name])} />
        <LinkColumn title="Customer Service" links={HELP_LINKS.map((l) => [l.href, l.label])} />

        <div className="col-span-2 sm:col-span-1">
          <h3 className="mb-4 text-sm font-semibold text-white">Contact</h3>
          <ul className="space-y-3 text-sm">
            {info.address && <li className={row}><MapPin className={icon} /> {info.address}</li>}
            {info.phone && <li className={row}><Phone className={icon} /> {info.isSample ? info.phone : <a href={telUrl(info.phone)} className="hover:text-brand">{info.phone}</a>}</li>}
            {info.email && <li className={row}><Mail className={icon} /> {info.isSample ? info.email : <a href={`mailto:${info.email}`} className="min-w-0 break-words hover:text-brand">{info.email}</a>}</li>}
            {info.hours && <li className={row}><Clock className={icon} /> <span className="whitespace-pre-line">{info.hours}</span></li>}
          </ul>
          {info.isSample && <p className="mt-3 text-xs text-white/75">Sample details shown for this demo website.</p>}
          {!info.address && !info.phone && !info.email && (
            <Link href="/pages/contact-us" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Send us a message</Link>
          )}
        </div>
      </div>

      {methods.length > 0 && (
        <div className="border-t border-white/10">
          <div className="container-x flex flex-wrap items-center gap-3 py-5 text-sm">
            <span className="font-semibold text-white">We accept</span>
            <ul className="flex flex-wrap gap-2">
              {methods.map((m) => (
                <li key={m.id} className="flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-semibold text-navy">{PAYMENT_MARKS[m.id]}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="border-t border-white/10">
        <div className="container-x flex flex-col items-center justify-between gap-3 py-5 text-center text-xs sm:text-left md:flex-row">
          <p>
            {s.footer?.copyright ?? `© ${new Date().getFullYear()} ${s.company?.name ?? s.storeName}. All rights reserved.`}
            {s.company?.pan ? ` PAN ${s.company.pan}` : ""}
          </p>
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            {LEGAL.map(([href, label]) => (
              <li key={href}><Link href={href} className="hover:text-brand">{label}</Link></li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}

function LinkColumn({ title, links }: { title: string; links: (readonly [string, string])[] }) {
  if (!links.length) return null;
  return (
    <div>
      <h3 className="mb-4 text-sm font-semibold text-white">{title}</h3>
      <ul className="space-y-2.5 text-sm">
        {links.map(([href, label]) => (
          <li key={href}><Link href={href} className="hover:text-brand">{label}</Link></li>
        ))}
      </ul>
    </div>
  );
}
