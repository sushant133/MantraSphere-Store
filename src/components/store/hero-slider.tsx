"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Slide } from "@/lib/hero";

const SWIPE_PX = 45;
const REDUCED = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCED);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

export function HeroSlider({ slides, autoplay = true, intervalSeconds = 6 }: { slides: Slide[]; autoplay?: boolean; intervalSeconds?: number }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false); // hover or keyboard focus
  const [stopped, setStopped] = useState(false); // pause button
  const reduced = usePrefersReducedMotion();
  const touch = useRef<{ x: number; y: number } | null>(null);

  const count = slides.length;
  const i = Math.min(index, Math.max(0, count - 1)); // the list can shrink when a banner expires
  const canPlay = autoplay && count > 1 && !reduced;
  const playing = canPlay && !held && !stopped;

  // Restarts whenever the slide changes, so a manual move always gets a full interval.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setIndex((i + 1) % count), intervalSeconds * 1000);
    return () => clearTimeout(t);
  }, [playing, i, count, intervalSeconds]);

  if (!count) return null;
  const go = (n: number) => setIndex((n + count) % count);
  const arrow = "grid size-9 place-items-center rounded-full bg-white/85 text-navy shadow transition hover:bg-white sm:absolute sm:top-1/2 sm:size-10 sm:-translate-y-1/2";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Offers and promotions"
      className="relative overflow-hidden rounded-2xl"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHeld(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHeld(false)}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!touch.current || count < 2) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        const dy = e.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? i + 1 : i - 1);
      }}
    >
      <div className="flex transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${i * 100}%)` }}>
        {slides.map((s, n) => (
          <SlideView key={s.id} slide={s} active={n === i} first={n === 0} label={`${n + 1} of ${count}`} />
        ))}
      </div>

      {count > 1 && (
        <div className="absolute inset-x-0 bottom-3 z-20 flex items-center justify-center gap-3 sm:static">
          <button type="button" onClick={() => go(i - 1)} className={cn(arrow, "sm:left-3")} aria-label="Previous slide">
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-1 rounded-full bg-navy/45 px-2 sm:absolute sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2">
            {slides.map((s, n) => (
              <button key={s.id} type="button" onClick={() => go(n)} aria-label={`Go to slide ${n + 1}`} aria-current={n === i || undefined} className="group grid h-7 place-items-center px-0.5">
                <span className={cn("block h-2 rounded-full transition-all", n === i ? "w-6 bg-brand" : "w-2 bg-white/70 group-hover:bg-white")} />
              </button>
            ))}
            {canPlay && (
              <button type="button" onClick={() => setStopped(!stopped)} aria-label={stopped ? "Play slideshow" : "Pause slideshow"} className="grid size-7 place-items-center text-white/85 hover:text-white">
                {stopped ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              </button>
            )}
          </div>
          <button type="button" onClick={() => go(i + 1)} className={cn(arrow, "sm:right-3")} aria-label="Next slide">
            <ChevronRight className="size-5" />
          </button>
        </div>
      )}
    </section>
  );
}

function SlideView({ slide: s, active, first, label }: { slide: Slide; active: boolean; first: boolean; label: string }) {
  const [broken, setBroken] = useState(false);
  const desktop = s.desktopImage ?? s.mobileImage;
  const image = !broken && desktop;
  const text = s.showText !== false || !image; // never leave a blank slide when artwork fails to load
  const onDark = !!image || s.theme !== "light";
  const button = text && s.buttonText && s.link;

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={label}
      inert={!active}
      className={cn(
        "relative flex min-h-[420px] w-full shrink-0 items-start sm:min-h-[400px] sm:items-center",
        s.theme === "orange" ? "bg-gradient-to-br from-brand to-brand-600" : s.theme === "light" ? "bg-gradient-to-br from-navy-50 to-white" : "bg-gradient-to-br from-navy via-navy-700 to-navy-600",
      )}
    >
      {image && (
        <picture className="absolute inset-0">
          {s.mobileImage && <source media="(max-width: 639px)" srcSet={s.mobileImage} />}
          <img
            src={image}
            alt={text ? "" : s.heading}
            className="size-full object-cover"
            loading={first ? "eager" : "lazy"}
            fetchPriority={first ? "high" : undefined}
            // The first image can fail before hydration, when onError is not attached yet.
            ref={(el) => {
              if (first && el?.complete && el.naturalWidth === 0) setBroken(true);
            }}
            onError={() => setBroken(true)}
          />
        </picture>
      )}
      {image && text && <div className="absolute inset-0 bg-gradient-to-b from-navy/85 via-navy/45 to-transparent to-65% sm:bg-gradient-to-r sm:to-60%" />}
      {text && (
        <div className="relative z-10 max-w-xl px-6 pb-16 pt-8 sm:px-16 sm:py-12">
          <h2 className={cn("text-3xl font-extrabold leading-tight sm:text-5xl", onDark ? "text-white" : "text-navy")}>{s.heading}</h2>
          {s.subheading && <p className={cn("mt-3 text-base sm:text-lg", onDark ? "text-white/90" : "text-navy/80")}>{s.subheading}</p>}
          {s.description && <p className={cn("mt-2 line-clamp-3 text-sm", onDark ? "text-white/80" : "text-navy/70")}>{s.description}</p>}
          {button && (
            <span className={cn("mt-5 inline-flex h-11 items-center rounded-full px-6 text-sm font-semibold shadow-lg", s.theme === "orange" && !image ? "bg-white text-brand-600" : "bg-brand text-white")}>{s.buttonText}</span>
          )}
        </div>
      )}
      {/* One link covers the whole banner, button included. */}
      {s.link && (
        <Link href={s.link} aria-label={button ? `${s.buttonText}: ${s.heading}` : s.heading} className="absolute inset-0 z-10 rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-brand focus-visible:ring-inset" />
      )}
    </div>
  );
}
