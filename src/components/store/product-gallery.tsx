"use client";

import { useState } from "react";
import { ProductImage } from "@/components/shared/misc";
import { cn } from "@/lib/utils";
import { isStockImage } from "@/lib/stock-images";

export function ProductGallery({ images, name }: { images: { url: string; alt?: string }[]; name: string }) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const current = images[active];
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row">
      {images.length > 1 && (
        <div className="scrollbar-none flex gap-2 overflow-x-auto sm:max-h-[520px] sm:flex-col sm:overflow-y-auto">
          {images.map((img, i) => (
            <button
              key={img.url + i}
              onClick={() => setActive(i)}
              className={cn("size-16 shrink-0 overflow-hidden rounded-lg border-2 bg-white p-1 sm:size-20", i === active ? "border-brand" : "border-transparent ring-1 ring-navy/10")}
              aria-label={`Show image ${i + 1}`}
            >
              <ProductImage src={img.url} alt="" />
            </button>
          ))}
        </div>
      )}
      <div
        className={cn("relative aspect-square min-w-0 flex-1 overflow-hidden rounded-2xl bg-white ring-1 ring-navy/8", current && !isStockImage(current.url) && "p-6 md:cursor-zoom-in")}
        onMouseMove={(e) => {
          if (!current) return;
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onMouseLeave={() => setZoom(null)}
      >
        <ProductImage src={current?.url} alt={current?.alt || name} />
        {isStockImage(current?.url) && <p className="absolute bottom-3 left-3 rounded-md bg-white/90 px-2.5 py-1 text-xs text-navy">Illustrative photo. The actual product may look different.</p>}
        {zoom && current && !isStockImage(current.url) && (
          <div
            className="pointer-events-none absolute inset-0 hidden bg-white bg-no-repeat md:block"
            style={{ backgroundImage: `url(${current.url})`, backgroundSize: "220%", backgroundPosition: `${zoom.x}% ${zoom.y}%` }}
            aria-hidden
          />
        )}
      </div>
    </div>
  );
}
