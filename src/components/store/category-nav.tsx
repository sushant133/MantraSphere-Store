"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tabs } from "@base-ui/react/tabs";
import { ArrowRight, ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CategoryNode } from "@/services/catalog";

/** Third-level links shown under a subcategory heading before "View all". */
const MAX_GROUP_LINKS = 6;
/** Delays (ms) so that merely crossing the bar doesn't open, switch or close the menu. */
const OPEN_DELAY = 150;
const SWITCH_DELAY = 80;
const CLOSE_DELAY = 250;

/** How many top-level categories sit directly in the bar per breakpoint; the rest live in the menu. */
const QUICK_LINK_VISIBILITY = ["flex", "flex", "hidden lg:flex", "hidden lg:flex", "hidden xl:flex"];

const contains = (n: CategoryNode, slug: string): boolean => n.slug === slug || n.children.some((c) => contains(c, slug));

/** Thumbnails are all-or-nothing per list, so lists without uploaded images stay plain text. */
export const hasImages = (list: CategoryNode[]) => list.some((c) => c.image);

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
  // Opened by click/keyboard: stays until dismissed instead of closing when the mouse leaves.
  const pinned = useRef(false);

  const active = tree.find((c) => c.id === activeId) ?? currentRoot ?? tree[0];

  // One height for every category (no jumping while browsing), taller only when the catalogue needs it.
  const roomy = tree.length > 8 || hasImages(tree) || tree.some((c) => c.children.length > 12 || c.children.some((s) => s.children.length > 0));

  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
  const show = (id: string | null) => {
    setActiveId(id);
    setOpen(true);
  };
  const close = () => {
    clearTimeout(timer.current);
    pinned.current = false;
    setOpen(false);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const dismiss = () => {
      clearTimeout(timer.current);
      pinned.current = false;
      setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) dismiss();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
      dismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="relative hidden border-t md:block"
      onPointerEnter={() => open && clearTimeout(timer.current)}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        if (pinned.current) clearTimeout(timer.current);
        else later(close, CLOSE_DELAY);
      }}
    >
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
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse" && !open) later(() => show(null), OPEN_DELAY);
              }}
              onClick={() => {
                if (open && pinned.current) return close();
                clearTimeout(timer.current);
                pinned.current = true;
                if (!open) show(null);
              }}
              className={cn("flex h-9 items-center gap-2 rounded-lg px-3.5 font-semibold text-white transition-colors", open ? "bg-brand-600" : "bg-navy hover:bg-navy-700")}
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
                      "pointer-events-auto flex max-h-[calc(100dvh-14rem)] min-h-60 overflow-hidden rounded-b-2xl border border-t-0 bg-white shadow-2xl motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150",
                      roomy ? "h-[28rem]" : "h-[23.5rem]",
                    )}
                  >
                    <div className="flex w-56 shrink-0 flex-col border-r bg-surface lg:w-64">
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
                            {hasImages(tree) && <CategoryThumb category={c} className="size-8" />}
                            <span className="line-clamp-2 min-w-0 flex-1">{c.name}</span>
                            <ChevronRight className="size-4 shrink-0 opacity-40" />
                          </Tabs.Tab>
                        ))}
                      </Tabs.List>
                      <Link href="/products" className="flex items-center justify-between border-t px-4 py-3 font-semibold hover:text-brand-600">
                        View all products <ArrowRight className="size-4" />
                      </Link>
                    </div>
                    <Tabs.Panel key={active.id} value={active.id} className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-5 outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset lg:p-6">
                      <CategoryPanel category={active} />
                    </Tabs.Panel>
                  </Tabs.Root>
                </div>
              </div>
            )}
          </div>
        )}

        {tree.slice(0, QUICK_LINK_VISIBILITY.length).map((c, i) => {
          const highlighted = open ? active?.id === c.id : currentRoot?.id === c.id;
          return (
            <Link
              key={c.id}
              href={`/category/${c.slug}`}
              aria-current={currentSlug === c.slug ? "page" : undefined}
              onClick={close}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                if (open || c.children.length > 0) later(() => show(c.id), open ? SWITCH_DELAY : OPEN_DELAY);
              }}
              className={cn("h-9 min-w-0 items-center rounded-lg px-3 transition-colors hover:bg-navy-50 hover:text-brand-600", QUICK_LINK_VISIBILITY[i], highlighted && "text-brand-600")}
            >
              <span className="truncate">{c.name}</span>
            </Link>
          );
        })}

        <Link href="/flash-sale" onClick={close} className="ml-auto flex h-9 shrink-0 items-center rounded-lg px-3 font-semibold text-brand hover:bg-brand-50">
          ⚡ Flash Sale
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
      <div className="mb-5 flex items-center justify-between gap-4 border-b pb-3">
        <p className="min-w-0 truncate text-lg font-bold">{category.name}</p>
        <Link href={`/category/${category.slug}`} className="flex shrink-0 items-center gap-1.5 font-semibold text-brand-600 hover:underline">
          Shop all <span className="sr-only">{category.name}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {groups.length > 0 && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-3">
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
          <ul className="-mx-2 grid grid-cols-2 gap-x-2 gap-y-1 lg:grid-cols-3">
            {single.map((s) => (
              <li key={s.id} className="min-w-0">
                <Link href={`/category/${s.slug}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface hover:text-brand-600">
                  {hasImages(single) && <CategoryThumb category={s} className="size-10" />}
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

/** Category image, or its initial when no image has been uploaded. */
export function CategoryThumb({ category, className }: { category: CategoryNode; className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg bg-navy-50 text-sm font-bold text-navy/50", className)}>
      {category.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={category.image} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        category.name.charAt(0)
      )}
    </span>
  );
}
