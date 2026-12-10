"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Loader2 } from "lucide-react";
import { formatNPR } from "@/lib/format";

type Suggest = { products: { name: string; slug: string; image?: string; price: number }[]; categories: { name: string; slug: string }[] };

export function SearchBox({ defaultValue = "" }: { defaultValue?: string }) {
  const [q, setQ] = useState(defaultValue);
  const [data, setData] = useState<Suggest | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (res.ok) setData(await res.json());
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const hasResults = data && (data.products.length > 0 || data.categories.length > 0);

  return (
    <div ref={box} className="relative w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          router.push(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
        className="flex h-11 items-center overflow-hidden rounded-full border-2 border-navy/10 bg-surface focus-within:border-brand focus-within:bg-white"
      >
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search TVs, rice cookers, fans, cookware…"
          aria-label="Search products"
          className="h-full flex-1 bg-transparent px-5 text-sm outline-none placeholder:text-muted-foreground"
        />
        <button type="submit" className="mr-1 grid size-9 place-items-center rounded-full bg-brand text-white hover:bg-brand-600" aria-label="Search">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
        </button>
      </form>
      {open && q.trim().length >= 2 && data && (
        <div className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-xl border bg-white shadow-xl">
          {!hasResults && <p className="px-4 py-3 text-sm text-muted-foreground">No matches. Press Enter to search everything.</p>}
          {data.categories.length > 0 && (
            <div className="border-b px-4 py-2">
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Categories</p>
              <div className="flex flex-wrap gap-2">
                {data.categories.map((c) => (
                  <Link key={c.slug} href={`/category/${c.slug}`} onClick={() => setOpen(false)} className="rounded-full bg-navy-50 px-3 py-1 text-xs text-navy hover:bg-navy hover:text-white">
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {data.products.map((p) => (
            <Link key={p.slug} href={`/products/${p.slug}`} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2 hover:bg-surface">
              <span className="size-10 shrink-0 overflow-hidden rounded-md border bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image ? <img src={p.image} alt="" className="size-full object-contain" /> : null}
              </span>
              <span className="flex-1 truncate text-sm">{p.name}</span>
              <span className="text-sm font-semibold text-navy">{formatNPR(p.price)}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
