"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import * as Icons from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "@/components/shared/misc";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: string };
type Group = { title: string; items: Item[] };

function NavList({ base, groups, onNavigate }: { base: string; groups: Group[]; onNavigate?: () => void }) {
  const path = usePathname();
  const sp = useSearchParams();
  const full = path + (sp.toString() ? `?${sp.toString()}` : "");
  // The most specific matching item is active (query-string items need an exact match).
  const score = (it: Item) => {
    const h = base + it.href;
    if (h.includes("?")) return full === h ? 10000 + h.length : -1;
    if (it.href === "") return path === base ? 1 : -1;
    return path === h || path.startsWith(h + "/") ? h.length : -1;
  };
  const best = groups.flatMap((g) => g.items).reduce<Item | null>((b, it) => (score(it) > (b ? score(b) : -1) ? it : b), null);
  return (
    <nav className="space-y-5 px-3 pb-6">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const href = base + it.href;
              const active = best === it;
              const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[it.icon] ?? Icons.Circle;
              return (
                <li key={it.href + it.label}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition",
                      active ? "bg-sidebar-primary text-white shadow-sm" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-white",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{it.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function DashboardSidebar({ base, groups, portalLabel }: { base: string; groups: Group[]; portalLabel: string }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-sidebar text-sidebar-foreground lg:flex">
      <div className="flex h-16 items-center gap-2 px-5">
        <Logo light size={32} className="[&>span:nth-child(2)]:text-base" />
      </div>
      <p className="mx-5 mb-4 rounded-md bg-white/10 px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-wider text-brand">{portalLabel}</p>
      <NavList base={base} groups={groups} />
    </aside>
  );
}

export function MobileSidebar({ base, groups, portalLabel }: { base: string; groups: Group[]; portalLabel: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="rounded-lg p-2 text-navy hover:bg-surface lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
        <Icons.Menu className="size-5" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto border-0 bg-sidebar p-0 text-sidebar-foreground">
          <SheetHeader className="p-5">
            <SheetTitle>
              <Logo light />
            </SheetTitle>
            <p className="text-xs font-semibold uppercase text-brand">{portalLabel}</p>
          </SheetHeader>
          <NavList base={base} groups={groups} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
