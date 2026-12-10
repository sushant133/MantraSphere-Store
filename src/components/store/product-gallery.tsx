"use client";

import { useState } from "react";
import { ProductImage } from "@/components/shared/misc";
import { cn } from "@/lib/utils";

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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" className="size-full object-contain" />
            </button>
          ))}
        </div>
      )}
      <div
        className="relative aspect-square flex-1 cursor-zoom-in overflow-hidden rounded-2xl bg-white p-6 ring-1 ring-navy/8"
        onMouseMove={(e) => {
          if (!current) return;
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onMouseLeave={() => setZoom(null)}
      >
        <ProductImage src={current?.url} alt={current?.alt || name} />
        {zoom && current && (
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
