"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronRight, Menu } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { CategoryNode } from "@/services/catalog";
import { HELP_LINKS } from "@/lib/store-nav";
import { Logo } from "@/components/shared/misc";
import { CategoryThumb, hasImages } from "./category-nav";

const rowClass = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-navy hover:bg-surface";

/** Drill-down menu: shows one category level at a time, however deep or long the tree is. */
export function MobileMenu({ tree, loggedIn }: { tree: CategoryNode[]; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [trail, setTrail] = useState<CategoryNode[]>([]);
  // The category just stepped out of, so focus (and scroll) returns to its row.
  const [returnTo, setReturnTo] = useState<string | null>(null);

  const close = () => setOpen(false);
  const current = trail.at(-1);
  const parent = trail.at(-2);
  const items = current?.children ?? tree;
  const showThumbs = hasImages(items);

  return (
    <>
      <button
        className="rounded-lg p-2 text-navy hover:bg-navy-50 md:hidden"
        aria-label="Open menu"
        onClick={() => {
          setTrail([]);
          setReturnTo(null);
          setOpen(true);
        }}
      >
        <Menu className="size-6" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="gap-0 p-0 data-[side=left]:w-[min(22rem,88vw)]">
          <SheetHeader className="shrink-0 border-b p-4">
            <SheetTitle>
              <Logo />
            </SheetTitle>
          </SheetHeader>

          {/* Keyed by level: each one starts scrolled to the top and fades in. */}
          <nav key={current?.id ?? "root"} aria-label="Menu" className="flex min-h-0 flex-1 flex-col motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200">
            {current && (
              <div className="shrink-0 border-b p-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setReturnTo(current.id);
                    setTrail(trail.slice(0, -1));
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-muted-foreground hover:bg-surface"
                >
                  <ArrowLeft className="size-4 shrink-0" />
                  <span className="truncate">
                    <span className="sr-only">Back to </span>
                    {parent?.name ?? "All categories"}
                  </span>
                </button>
                <Link href={`/category/${current.slug}`} onClick={close} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 hover:bg-surface">
                  <span className="min-w-0 truncate text-base font-bold text-navy">{current.name}</span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-600">
                    Shop all <ArrowRight className="size-4" />
                  </span>
                </Link>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {!current && <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase text-muted-foreground">Shop by category</p>}
              <ul>
                {items.map((c) => (
                  <li key={c.id}>
                    {c.children.length > 0 ? (
                      <button type="button" autoFocus={c.id === returnTo} onClick={() => setTrail([...trail, c])} className={rowClass}>
                        {showThumbs && <CategoryThumb category={c} className="size-9" />}
                        <span className="min-w-0 flex-1">{c.name}</span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </button>
                    ) : (
                      <Link href={`/category/${c.slug}`} onClick={close} className={rowClass}>
                        {showThumbs && <CategoryThumb category={c} className="size-9" />}
                        <span className="min-w-0 flex-1">{c.name}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              {!current && (
                <div className="mt-2 border-t pt-2">
                  {[
                    ["/products", "All Products"],
                    ["/flash-sale", "⚡ Flash Sale"],
                    ["/offers", "Offers & Festival Deals"],
                    ["/compare", "Compare Products"],
                    [loggedIn ? "/account" : "/login", loggedIn ? "My Account" : "Sign in / Register"],
                  ].map(([href, label]) => (
                    <Link key={href} href={href} onClick={close} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-navy hover:bg-surface">
                      {label}
                    </Link>
                  ))}
                  <p className="mt-2 border-t px-3 pb-1 pt-4 text-xs font-semibold uppercase text-muted-foreground">Help & Support</p>
                  {HELP_LINKS.map((l) => (
                    <Link key={l.href} href={l.href} onClick={close} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-navy hover:bg-surface">
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
