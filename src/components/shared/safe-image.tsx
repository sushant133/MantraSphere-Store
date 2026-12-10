"use client";

import { useState } from "react";

/** An image that shows `fallback` instead of the browser's broken-image icon when the file cannot be loaded. */
export function SafeImage({ src, alt, className, fallback = null, mobileSrc, loading = "lazy" }: { src: string; alt: string; className?: string; fallback?: React.ReactNode; mobileSrc?: string | null; loading?: "lazy" | "eager" }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return fallback;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      className={className}
      onError={() => setFailed(src)}
      // It may have failed before hydration, when onError was not attached yet: ask again so onError fires.
      ref={(el) => {
        if (el?.complete && el.naturalWidth === 0 && !el.dataset.retried) {
          el.dataset.retried = "1";
          el.src = src;
        }
      }}
    />
  );
  if (!mobileSrc) return img;
  return (
    <picture className="contents">
      <source media="(max-width: 639px)" srcSet={mobileSrc} />
      {img}
    </picture>
  );
}
