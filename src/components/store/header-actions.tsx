"use client";

import Link from "next/link";
import { Bell, GitCompare, Heart, ShoppingCart, User, type LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const iconCls = "relative rounded-full p-2 text-navy transition-colors hover:bg-navy-50 sm:p-2.5";

function Count({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
      {n > 99 ? "99+" : n}
    </span>
  );
}

function IconLink({ href, label, detail, icon: Icon, count = 0, className, children }: { href: string; label: string; detail?: string; icon: LucideIcon; count?: number; className?: string; children?: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Link href={href} aria-label={detail ? `${label}, ${detail}` : label} className={cn(iconCls, className)} />}>
        <Icon className="size-5" />
        {children}
        <Count n={count} />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

/** Icon navigation in the main bar. Every icon has an accessible name and a hover/focus tooltip. */
export function HeaderActions({ firstName, cartCount, unread }: { firstName: string | null; cartCount: number; unread: number }) {
  const account = (path: string) => (firstName ? path : `/login?next=${path}`);
  return (
    <TooltipProvider delay={200}>
      <nav aria-label="Account and cart" className="ml-auto flex shrink-0 items-center lg:gap-1">
        <IconLink href="/compare" label="Compare Products" icon={GitCompare} className="hidden lg:block" />
        <IconLink href={account("/account/notifications")} label="Notifications" detail={unread ? `${unread} unread` : undefined} icon={Bell} count={unread} />
        <IconLink href={account("/account/wishlist")} label="Wishlist" icon={Heart} />
        <IconLink href="/cart" label="Shopping Cart" detail={`${cartCount} items`} icon={ShoppingCart} count={cartCount} />
        <IconLink href={firstName ? "/account" : "/login"} label="My Account" detail={firstName ? undefined : "sign in"} icon={User} className="flex items-center gap-2 sm:px-3">
          <span className="hidden max-w-28 truncate text-sm font-medium xl:inline">{firstName ? `Hi, ${firstName}` : "Sign in"}</span>
        </IconLink>
      </nav>
    </TooltipProvider>
  );
}
