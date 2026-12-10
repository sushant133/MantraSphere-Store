import { User, Package, MapPin, Heart, Clock, RotateCcw, KeyRound, Bell, LogOut } from "lucide-react";
import { requireCustomerPage } from "@/lib/auth/guards";
import { logoutAction } from "@/actions/auth";
import { AccountNavLink } from "@/components/store/account-nav";

const NAV = [
  { href: "/account", label: "Profile", icon: User },
  { href: "/account/orders", label: "My Orders", icon: Package },
  { href: "/account/addresses", label: "Address Book", icon: MapPin },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/recently-viewed", label: "Recently Viewed", icon: Clock },
  { href: "/account/returns", label: "Returns & Cancellations", icon: RotateCcw },
  { href: "/account/notifications", label: "Notifications", icon: Bell },
  { href: "/account/password", label: "Change Password", icon: KeyRound },
];

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const me = await requireCustomerPage();
  return (
    <div className="container-x py-6">
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="h-fit rounded-2xl bg-white p-3 ring-1 ring-navy/8">
          <div className="mb-2 flex items-center gap-3 border-b p-3">
            <span className="grid size-11 place-items-center rounded-full bg-navy text-lg font-bold text-white">{me.name.charAt(0).toUpperCase()}</span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-navy">{me.name}</p>
              <p className="truncate text-xs text-muted-foreground">{me.email}</p>
            </div>
          </div>
          <nav className="scrollbar-none flex gap-1 overflow-x-auto lg:flex-col">
            {NAV.map(({ href, label, icon: Icon }) => (
              <AccountNavLink key={href} href={href} exact={href === "/account"}>
                <Icon className="size-4" /> {label}
              </AccountNavLink>
            ))}
            <form action={logoutAction}>
              <button className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">
                <LogOut className="size-4" /> Log out
              </button>
            </form>
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
