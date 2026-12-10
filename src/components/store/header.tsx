import Link from "next/link";
import { Phone, Truck } from "lucide-react";
import { getCustomer } from "@/lib/auth/session";
import { getSettings } from "@/services/settings";
import { getCategoryTree } from "@/services/catalog";
import { cartCount } from "@/services/cart";
import { getLivePromotions } from "@/services/promotions";
import { unreadCustomerCount } from "@/services/support";
import { telUrl } from "@/lib/contact";
import { Logo } from "@/components/shared/misc";
import { SearchBox } from "./search-box";
import { HelpMenu } from "./help-menu";
import { HeaderActions } from "./header-actions";
import { CategoryNav } from "./category-nav";
import { MobileMenu } from "./mobile-menu";

export async function StoreHeader() {
  const [settings, customer, tree, count, promos] = await Promise.all([
    getSettings(),
    getCustomer(),
    getCategoryTree(),
    cartCount(),
    getLivePromotions(),
  ]);
  const unread = customer ? await unreadCustomerCount(customer.id) : 0;
  const announcement = promos.find((p) => p.showInAnnouncementBar);
  const annText = announcement ? `${announcement.name}${announcement.festivalName ? ` — ${announcement.festivalName}` : ""}: ${announcement.description?.slice(0, 90) ?? "Limited time offer!"}` : settings.announcement?.enabled ? settings.announcement.text : null;
  const annLink = announcement ? `/offers/${announcement.slug}` : settings.announcement?.link;

  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_1px_0_rgba(11,31,75,0.08)]">
      {annText && (
        <div className="bg-brand text-white">
          <div className="container-x flex h-8 items-center justify-center text-center text-xs font-medium sm:text-sm">
            {annLink ? (
              <Link href={annLink} className="truncate hover:underline">
                {annText}
              </Link>
            ) : (
              <span className="truncate">{annText}</span>
            )}
          </div>
        </div>
      )}
      <div className="hidden bg-navy text-white/80 md:block">
        <div className="container-x flex h-8 items-center justify-between text-xs">
          <div className="flex items-center gap-5">
            {settings.contact?.phone && (
              <a href={telUrl(settings.contact.phone)} className="flex items-center gap-1.5 hover:text-white">
                <Phone className="size-3.5" /> {settings.contact.phone}
              </a>
            )}
            <span className="flex items-center gap-1.5">
              <Truck className="size-3.5" /> Delivery across all 7 provinces
            </span>
          </div>
          <div className="flex items-center gap-5">
            <HelpMenu />
            <Link href="/track-order" className="hover:text-white">
              Track Order
            </Link>
            <Link href="/offers" className="font-semibold text-brand hover:text-white">
              Offers
            </Link>
          </div>
        </div>
      </div>
      <div className="container-x flex h-16 items-center gap-3 md:h-20 md:gap-4 lg:gap-8">
        <MobileMenu tree={tree} loggedIn={!!customer} />
        <Link href="/" aria-label="MantraSphere Mart home" className="shrink-0">
          <Logo size={44} className="[&>span:nth-child(2)]:hidden sm:[&>span:nth-child(2)]:inline" />
        </Link>
        <div className="hidden min-w-0 flex-1 md:block">
          <SearchBox />
        </div>
        <HeaderActions firstName={customer ? customer.name.split(" ")[0] : null} cartCount={count} unread={unread} />
      </div>
      <div className="container-x pb-3 md:hidden">
        <SearchBox />
      </div>
      <CategoryNav tree={tree} />
    </header>
  );
}
