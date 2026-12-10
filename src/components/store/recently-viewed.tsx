"use client";

import { useEffect, useState } from "react";
import { useRecentlyViewedIds } from "./client-bits";
import type { CardProduct } from "@/services/catalog";
import { recentlyViewedCardsAction } from "@/actions/public";
import { ProductCard, SectionHeading } from "./product-card";

/** Guest-friendly recently viewed strip, backed by localStorage ids. */
export function RecentlyViewedStrip({ title = "Recently Viewed", exclude }: { title?: string; exclude?: string }) {
  const ids = useRecentlyViewedIds().filter((x) => x !== exclude);
  const [items, setItems] = useState<CardProduct[]>([]);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    recentlyViewedCardsAction(key.split(",")).then(setItems).catch(() => {});
  }, [key]);
  if (!items.length) return null;
  return (
    <section className="container-x py-8">
      <SectionHeading title={title} />
      <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {items.map((p) => (
          <ProductCard key={p.id} p={p} className="w-44 shrink-0 snap-start sm:w-56" />
        ))}
      </div>
    </section>
  );
}
