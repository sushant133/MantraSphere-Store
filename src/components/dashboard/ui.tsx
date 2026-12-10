import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Pagination } from "@/components/shared/misc";
import { buttonVariants } from "@/components/ui/button";

export function PageHeader({ title, description, actions, back }: { title: string; description?: string; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && (
          <Link href={back.href} className="text-sm text-muted-foreground hover:text-brand">
            ← {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-navy">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function LinkButton({ href, children, variant = "default", className }: { href: string; children: React.ReactNode; variant?: "default" | "outline" | "secondary" | "ghost"; className?: string }) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant }), variant === "default" && "bg-brand text-white hover:bg-brand-600", "h-9 px-3.5", className)}>
      {children}
    </Link>
  );
}

export function Card({ title, description, children, className, actions }: { title?: string; description?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-white p-5 shadow-xs", className)}>
      {(title || actions) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-semibold text-navy">{title}</h2>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, icon: Icon, hint, tone = "navy", href }: { label: string; value: React.ReactNode; icon: LucideIcon; hint?: string; tone?: "navy" | "orange" | "green" | "red" | "amber" | "violet"; href?: string }) {
  const tones = {
    navy: "bg-navy-50 text-navy",
    orange: "bg-brand-50 text-brand",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-rose-50 text-rose-600",
    amber: "bg-amber-50 text-amber-600",
    violet: "bg-violet-50 text-violet-600",
  };
  const inner = (
    <div className="flex items-start justify-between gap-3 rounded-xl border bg-white p-4 shadow-xs transition hover:shadow-md">
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 truncate text-xl font-bold text-navy">{value}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
      </div>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", tones[tone])}>
        <Icon className="size-5" />
      </span>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export type Column<T> = { header: React.ReactNode; cell: (row: T) => React.ReactNode; className?: string };

export function DataTable<T>({ rows, columns, empty = "No records found.", rowKey }: { rows: T[]; columns: Column<T>[]; empty?: string; rowKey: (row: T) => string }) {
  return (
    <div className="overflow-x-auto rounded-xl border bg-white shadow-xs">
      <table className="w-full text-sm">
        <thead className="border-b bg-surface/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {columns.map((c, i) => (
              <th key={i} className={cn("whitespace-nowrap px-4 py-3 font-semibold", c.className)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-muted-foreground">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)} className="hover:bg-surface/50">
                {columns.map((c, i) => (
                  <td key={i} className={cn("px-4 py-3 align-middle", c.className)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function ListPagination({ page, total, perPage, base, sp }: { page: number; total: number; perPage: number; base: string; sp: Record<string, string | string[] | undefined> }) {
  const pages = Math.ceil(total / perPage);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="mt-8 text-xs text-muted-foreground">
        {total === 0 ? "0 results" : `Showing ${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} of ${total}`}
      </p>
      <Pagination
        page={page}
        pages={pages}
        makeHref={(p) => {
          const u = new URLSearchParams();
          for (const [k, v] of Object.entries(sp)) if (v != null && k !== "page") u.set(k, String(v));
          if (p > 1) u.set("page", String(p));
          const s = u.toString();
          return s ? `${base}?${s}` : base;
        }}
      />
    </div>
  );
}

/** GET-based filter bar (works without JS). */
export function FilterBar({
  action,
  q,
  placeholder = "Search…",
  selects = [],
  extra,
}: {
  action: string;
  q?: string;
  placeholder?: string;
  selects?: { name: string; value?: string; options: { value: string; label: string }[]; label: string }[];
  extra?: React.ReactNode;
}) {
  return (
    <form method="get" action={action} className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-52 flex-1">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input name="q" defaultValue={q} placeholder={placeholder} className="h-9 w-full rounded-lg border bg-white pl-9 pr-3 text-sm" />
      </div>
      {selects.map((s) => (
        <select key={s.name} name={s.name} defaultValue={s.value ?? ""} aria-label={s.label} className="h-9 rounded-lg border bg-white px-2 text-sm">
          <option value="">{s.label}: All</option>
          {s.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
      {extra}
      <button className="h-9 rounded-lg bg-navy px-4 text-sm font-medium text-white hover:bg-navy-700">Filter</button>
      <Link href={action} className="grid h-9 place-items-center rounded-lg border bg-white px-3 text-sm">
        Reset
      </Link>
    </form>
  );
}

export function sp1(sp: Record<string, string | string[] | undefined>, k: string): string | undefined {
  const v = sp[k];
  return Array.isArray(v) ? v[0] : v;
}

export function pageNum(sp: Record<string, string | string[] | undefined>): number {
  return Math.max(1, Number(sp1(sp, "page")) || 1);
}
