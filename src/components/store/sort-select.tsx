"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Sort by</span>
      <select
        value={value}
        onChange={(e) => {
          const u = new URLSearchParams(sp.toString());
          u.set("sort", e.target.value);
          u.delete("page");
          router.push(`${pathname}?${u.toString()}`);
        }}
        className="h-9 rounded-lg border bg-white px-2"
      >
        <option value="relevance">Relevance</option>
        <option value="newest">Newest</option>
        <option value="popular">Best selling</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
        <option value="rating">Top rated</option>
      </select>
    </label>
  );
}
