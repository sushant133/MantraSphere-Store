import Link from "next/link";
import type { CardProduct } from "@/services/catalog";
import { Price, ProductImage, Stars } from "@/components/shared/misc";
import { discountPercent } from "@/lib/format";
import { QuickAddButton, WishlistButton, Countdown } from "./client-bits";
import { cn } from "@/lib/utils";
import { isStockImage } from "@/lib/stock-images";

export function ProductCard({ p, wishlisted, className }: { p: CardProduct; wishlisted?: boolean; className?: string }) {
  const pct = discountPercent(p.regularPrice, p.finalPrice);
  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-navy/8 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-navy/15 hover:shadow-[0_12px_30px_-12px_rgba(11,31,75,0.25)]",
        className,
      )}
    >
      <Link href={`/products/${p.slug}`} aria-label={p.name} className="absolute inset-0 z-[1] rounded-2xl focus-visible:ring-3 focus-visible:ring-ring/50" />
      <div className={cn("relative aspect-square overflow-hidden bg-surface", !isStockImage(p.image) && "p-4")}>
        <ProductImage src={p.image} alt={p.name} className="transition duration-300 group-hover:scale-105" />
        <div className="absolute left-2.5 top-2.5 flex flex-col gap-1">
          {pct > 0 && <span className="rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white">-{pct}%</span>}
          {p.isNewArrival && <span className="rounded-md bg-navy px-1.5 py-0.5 text-[11px] font-semibold text-white">NEW</span>}
          {!p.inStock && <span className="rounded-md bg-slate-700 px-1.5 py-0.5 text-[11px] font-semibold text-white">Sold out</span>}
        </div>
        <WishlistButton productId={p.id} initial={wishlisted} className="absolute right-2.5 top-2.5 z-[2] opacity-100 sm:opacity-0 sm:group-hover:opacity-100" />
        {p.flashEndsAt && (
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between rounded-lg bg-navy/90 px-2 py-1 text-[11px] text-white">
            <span className="font-semibold text-brand">⚡ Flash</span>
            <Countdown endsAt={p.flashEndsAt} compact />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        {p.brandName && <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{p.brandName}</span>}
        <h3 className="mt-0.5 line-clamp-2 min-h-10 text-sm font-medium leading-5 text-foreground group-hover:text-navy">{p.name}</h3>
        {p.ratingCount > 0 && (
          <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Stars value={p.rating} /> ({p.ratingCount})
          </div>
        )}
        {p.discountLabel && !p.flashEndsAt && <span className="mt-1 truncate text-[11px] font-medium text-brand">{p.discountLabel}</span>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <Price final={p.finalPrice} original={p.regularPrice} size="sm" className="flex-col gap-0" />
          <QuickAddButton productId={p.id} slug={p.slug} disabled={!p.inStock} className="relative z-[2]" />
        </div>
      </div>
    </div>
  );
}

export function ProductGrid({ products, wishlist, className }: { products: CardProduct[]; wishlist?: Set<string>; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4", className)}>
      {products.map((p) => (
        <ProductCard key={p.id} p={p} wishlisted={wishlist?.has(p.id)} />
      ))}
    </div>
  );
}

export function SectionHeading({ title, href, action, subtitle }: { title: string; href?: string; action?: React.ReactNode; subtitle?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-xl font-bold text-navy sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
      {href && (
        <Link href={href} className="shrink-0 text-sm font-semibold text-brand hover:underline">
          View all →
        </Link>
      )}
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border">
          <div className="aspect-square animate-pulse bg-surface" />
          <div className="space-y-2 p-3.5">
            <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
            <div className="h-4 animate-pulse rounded bg-surface" />
            <div className="h-5 w-1/2 animate-pulse rounded bg-surface" />
          </div>
        </div>
      ))}
    </div>
  );
}
