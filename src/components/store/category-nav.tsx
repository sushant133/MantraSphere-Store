"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tabs } from "@base-ui/react/tabs";
import { ArrowRight, ChevronDown, ChevronRight, LayoutGrid, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { SafeImage } from "@/components/shared/safe-image";
import type { CategoryNode } from "@/services/catalog";

/** Third-level links shown under a subcategory heading before "View all". */
const MAX_GROUP_LINKS = 6;
/** Delay (ms) before a hovered category inside the open menu is shown, so diagonal mouse moves don't switch it. */
const SWITCH_DELAY = 80;
const OUTSIDE_EVENTS = ["pointerdown", "wheel", "touchmove"];

/** How many top-level categories sit directly in the bar per breakpoint; the rest live in the menu. */
const QUICK_LINK_VISIBILITY = ["flex", "flex", "hidden lg:flex", "hidden lg:flex", "hidden xl:flex"];

const contains = (n: CategoryNode, slug: string): boolean => n.slug === slug || n.children.some((c) => contains(c, slug));

/** Thumbnails are all-or-nothing per list, so lists without uploaded images stay plain text. */
export const hasImages = (list: CategoryNode[]) => list.some((c) => c.image);

/**
 * Category bar. Hovering it only highlights links: the menu opens on click or keyboard alone, so moving the
 * mouse across the header never covers the page below.
 */
export function CategoryNav({ tree }: { tree: CategoryNode[] }) {
  const path = usePathname();
  const currentSlug = path.startsWith("/category/") ? path.split("/")[2] : null;
  const currentRoot = currentSlug ? tree.find((c) => contains(c, currentSlug)) : undefined;

  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const active = tree.find((c) => c.id === activeId) ?? currentRoot ?? tree[0];

  // One height for every category (no jumping while browsing), taller only when the catalogue needs it.
  const roomy = tree.length > 8 || tree.some((c) => c.children.length > 8 || c.children.some((s) => s.children.length > 0));

  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
  const close = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const dismiss = () => {
      clearTimeout(timer.current);
      setOpen(false);
    };
    // Pressing or scrolling the page outside the menu closes it, so it never follows the sticky header down.
    const onOutside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) dismiss();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
      dismiss();
    };
    for (const type of OUTSIDE_EVENTS) document.addEventListener(type, onOutside, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    return () => {
      for (const type of OUTSIDE_EVENTS) document.removeEventListener(type, onOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative hidden border-t md:block">
      <nav aria-label="Product categories" className="container-x flex h-12 items-center gap-1 text-sm font-medium text-navy">
        {active && (
          // The panel directly follows its button in the DOM, so Tab moves straight into it.
          <div
            className="mr-2 shrink-0"
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
            }}
          >
            <button
              ref={trigger}
              type="button"
              aria-expanded={open}
              aria-controls={open ? "category-menu" : undefined}
              onClick={() => {
                if (open) return close();
                setActiveId(null);
                setOpen(true);
              }}
              className={cn("flex h-9 items-center gap-2 rounded-lg px-3.5 font-semibold text-white transition-colors", open ? "bg-navy-700" : "bg-navy hover:bg-navy-700")}
            >
              <LayoutGrid className="size-4" />
              All Categories
              <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
            </button>

            {open && (
              <div id="category-menu" ref={panel} className="pointer-events-none absolute inset-x-0 top-full z-50">
                <div className="container-x">
                  <Tabs.Root
                    orientation="vertical"
                    value={active.id}
                    onValueChange={(id) => {
                      clearTimeout(timer.current);
                      setActiveId(id as string);
                    }}
                    onClick={(e) => {
                      if ((e.target as Element).closest("a")) close();
                    }}
                    className={cn(
                      "pointer-events-auto mt-1 flex max-h-[calc(100dvh-14rem)] min-h-60 max-w-3xl overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-navy/10 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150",
                      roomy ? "h-[28rem]" : "h-[23rem]",
                    )}
                  >
                    <div className="flex w-56 shrink-0 flex-col border-r bg-surface">
                      <Tabs.List activateOnFocus aria-label="Categories" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain p-2">
                        {tree.map((c) => (
                          <Tabs.Tab
                            key={c.id}
                            value={c.id}
                            onPointerEnter={(e) => {
                              if (e.pointerType === "mouse") later(() => setActiveId(c.id), SWITCH_DELAY);
                            }}
                            className="flex w-full shrink-0 items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset data-active:bg-white data-active:text-brand-600 data-active:shadow-sm"
                          >
                            <span className="line-clamp-2 min-w-0 flex-1">{c.name}</span>
                            <ChevronRight className="size-4 shrink-0 opacity-40" />
                          </Tabs.Tab>
                        ))}
                      </Tabs.List>
                      <Link href="/products" className="flex items-center justify-between border-t px-4 py-3 font-semibold hover:text-brand-600">
                        View all products <ArrowRight className="size-4" />
                      </Link>
                    </div>
                    <Tabs.Panel key={active.id} value={active.id} className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-5 outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset">
                      <CategoryPanel category={active} />
                    </Tabs.Panel>
                  </Tabs.Root>
                </div>
              </div>
            )}
          </div>
        )}

        {tree.slice(0, QUICK_LINK_VISIBILITY.length).map((c, i) => {
          return (
            <Link
              key={c.id}
              href={`/category/${c.slug}`}
              aria-current={currentSlug === c.slug ? "page" : undefined}
              onClick={close}
              className={cn("h-9 min-w-0 items-center rounded-lg px-3 transition-colors hover:bg-navy-50 hover:text-brand-600", QUICK_LINK_VISIBILITY[i], currentRoot?.id === c.id && "text-brand-600")}
            >
              <span className="truncate">{c.name}</span>
            </Link>
          );
        })}

        <Link href="/flash-sale" onClick={close} className="ml-auto flex h-9 shrink-0 items-center rounded-lg px-3 font-semibold text-brand hover:bg-brand-50">
          <Zap className="mr-1.5 size-4 fill-current" /> Flash Sale
        </Link>
      </nav>
    </div>
  );
}

function CategoryPanel({ category }: { category: CategoryNode }) {
  const groups = category.children.filter((c) => c.children.length > 0);
  const single = category.children.filter((c) => c.children.length === 0);
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-4 border-b pb-3">
        <p className="min-w-0 truncate text-lg font-bold">{category.name}</p>
        <Link href={`/category/${category.slug}`} className="flex shrink-0 items-center gap-1.5 font-semibold text-brand-600 hover:underline">
          Shop all <span className="sr-only">{category.name}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {groups.length > 0 && (
        <div className="grid grid-cols-2 gap-6">
          {groups.map((g) => (
            <div key={g.id} className="min-w-0">
              <Link href={`/category/${g.slug}`} className="font-semibold hover:text-brand-600">
                {g.name}
              </Link>
              <ul className="mt-1.5 font-normal text-muted-foreground">
                {g.children.slice(0, MAX_GROUP_LINKS).map((s) => (
                  <li key={s.id}>
                    <Link href={`/category/${s.slug}`} className="block py-1 hover:text-brand-600">
                      {s.name}
                    </Link>
                  </li>
                ))}
                {g.children.length > MAX_GROUP_LINKS && (
                  <li>
                    <Link href={`/category/${g.slug}`} className="block py-1 font-medium text-brand-600 hover:underline">
                      View all {g.children.length}
                      <span className="sr-only"> in {g.name}</span>
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>
      )}

      {single.length > 0 && (
        <div className={cn(groups.length > 0 && "mt-6 border-t pt-4")}>
          {groups.length > 0 && <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">More in {category.name}</p>}
          <ul className="-mx-2 grid grid-cols-2 gap-1">
            {single.map((s) => (
              <li key={s.id} className="min-w-0">
                <Link href={`/category/${s.slug}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface hover:text-brand-600">
                  {hasImages(single) && <CategoryThumb category={s} className="size-12" />}
                  <span className="line-clamp-2 min-w-0">{s.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {category.children.length === 0 && <p className="font-normal text-muted-foreground">Browse every product in {category.name}.</p>}
    </>
  );
}

/** Category image, or its initial when there is none. */
export function CategoryThumb({ category, className }: { category: CategoryNode; className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg bg-navy-50 text-sm font-bold text-navy/50", className)}>
      <CategoryImage src={category.image} name={category.name} />
    </span>
  );
}

export function CategoryImage({ src, name, className }: { src?: string; name: string; className?: string }) {
  const initial = <span className={cn("font-bold text-navy/50", className)}>{name.charAt(0)}</span>;
  return src ? <SafeImage src={src} alt="" className={cn("size-full object-cover", className)} fallback={initial} /> : initial;
}
