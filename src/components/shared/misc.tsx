import Link from "next/link";
import { ChevronLeft, ChevronRight, PackageOpen, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNPR, discountPercent } from "@/lib/format";

/**
 * Brand logo (public/logo.png) + "MantraSphere Mart" wordmark. On dark
 * backgrounds (`light`) the mark sits on a white badge so the blue stays visible.
 */
export function Logo({ className, light = false, size = 40 }: { className?: string; light?: boolean; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-bold tracking-tight", className)}>
      <span
        className={cn("grid shrink-0 place-items-center", light && "rounded-full bg-white p-1 shadow-sm")}
        style={{ width: size + (light ? 8 : 0), height: size + (light ? 8 : 0) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={size} height={size} className="size-full object-contain" />
      </span>
      <span className={cn("text-lg leading-none", light ? "text-white" : "text-navy")}>
        MantraSphere<span className="text-brand"> Mart</span>
      </span>
      <span className="sr-only">MantraSphere Mart</span>
    </span>
  );
}

/** The full logo artwork (with "Innovations Pvt. Ltd." text) for large placements. */
export function LogoFull({ className, size = 160 }: { className?: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.png" alt="MantraSphere" width={size} height={Math.round((size * 591) / 533)} className={cn("object-contain", className)} />;
}

export function Price({ final, original, className, size = "md" }: { final: number; original?: number; className?: string; size?: "sm" | "md" | "lg" }) {
  const pct = original ? discountPercent(original, final) : 0;
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      <span className={cn("font-bold text-navy", size === "lg" ? "text-3xl" : size === "md" ? "text-lg" : "text-base")}>{formatNPR(final)}</span>
      {pct > 0 && (
        <>
          <span className="text-sm text-muted-foreground line-through">{formatNPR(original)}</span>
          <span className="text-xs font-semibold text-emerald-600">{pct}% off</span>
        </>
      )}
    </div>
  );
}

export function EmptyState({
  icon: Icon = PackageOpen,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-white px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-full bg-navy-50 text-navy">
        <Icon className="size-7" />
      </div>
      <h3 className="text-base font-semibold text-navy">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Pagination({ page, pages, makeHref }: { page: number; pages: number; makeHref: (p: number) => string }) {
  if (pages <= 1) return null;
  const nums: number[] = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) nums.push(i);
  const cls = "grid h-9 min-w-9 place-items-center rounded-lg border bg-white px-3 text-sm hover:border-navy";
  return (
    <nav className="mt-8 flex items-center justify-center gap-1.5" aria-label="Pagination">
      {page > 1 && (
        <Link href={makeHref(page - 1)} className={cls} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </Link>
      )}
      {nums.map((n) => (
        <Link key={n} href={makeHref(n)} className={cn(cls, n === page && "border-navy bg-navy text-white")} aria-current={n === page ? "page" : undefined}>
          {n}
        </Link>
      ))}
      {page < pages && (
        <Link href={makeHref(page + 1)} className={cls} aria-label="Next page">
          <ChevronRight className="size-4" />
        </Link>
      )}
    </nav>
  );
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  confirmed: "bg-sky-50 text-sky-700 ring-sky-200",
  processing: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  shipped: "bg-violet-50 text-violet-700 ring-violet-200",
  out_for_delivery: "bg-purple-50 text-purple-700 ring-purple-200",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  live: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  published: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  scheduled: "bg-sky-50 text-sky-700 ring-sky-200",
  new: "bg-amber-50 text-amber-700 ring-amber-200",
  in_progress: "bg-sky-50 text-sky-700 ring-sky-200",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  disabled: "bg-slate-100 text-slate-700 ring-slate-200",
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  inactive: "bg-slate-100 text-slate-700 ring-slate-200",
  initiated: "bg-slate-100 text-slate-700 ring-slate-200",
  expired: "bg-slate-100 text-slate-600 ring-slate-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  failed: "bg-rose-50 text-rose-700 ring-rose-200",
  blocked: "bg-rose-50 text-rose-700 ring-rose-200",
  suspended: "bg-orange-50 text-orange-700 ring-orange-200",
  returned: "bg-orange-50 text-orange-700 ring-orange-200",
  refunded: "bg-orange-50 text-orange-700 ring-orange-200",
  partially_refunded: "bg-orange-50 text-orange-700 ring-orange-200",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset",
        STATUS_COLORS[status] ?? "bg-slate-100 text-slate-700 ring-slate-200",
        className,
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function ProductImage({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src)
    return (
      <div className={cn("grid size-full place-items-center bg-gradient-to-br from-navy-50 to-white text-navy/40", className)} aria-label={alt}>
        <PackageOpen className="size-1/3" />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className={cn("size-full object-contain", className)} />;
}

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex text-amber-400", className)} aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 20 20" className="size-3.5" fill={i <= Math.round(value) ? "currentColor" : "none"} stroke="currentColor">
          <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
        </svg>
      ))}
    </span>
  );
}
