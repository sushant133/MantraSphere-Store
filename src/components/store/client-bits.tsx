"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Heart, ShoppingCart, Loader2, GitCompare } from "lucide-react";
import { cn } from "@/lib/utils";
import { addToCartAction, toggleWishlistAction, trackViewAction } from "@/actions/store";

export function QuickAddButton({ productId, slug, disabled, className }: { productId: string; slug: string; disabled?: boolean; className?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={disabled || pending}
      aria-label="Add to cart"
      onClick={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await addToCartAction(productId, null, 1);
          if (res.ok) {
            toast.success("Added to cart", { action: { label: "View cart", onClick: () => router.push("/cart") } });
            router.refresh();
          } else if (res.message.includes("choose an option")) {
            router.push(`/products/${slug}`);
          } else toast.error(res.message);
        });
      }}
      className={cn(
        "grid size-9 place-items-center rounded-full bg-navy text-white shadow transition hover:bg-brand disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
    </button>
  );
}

export function WishlistButton({ productId, initial = false, className, withLabel }: { productId: string; initial?: boolean; className?: string; withLabel?: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={on ? "Remove from wishlist" : "Add to wishlist"}
      aria-pressed={on}
      disabled={pending}
      onClick={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await toggleWishlistAction(productId);
          if (res.ok) {
            setOn(!!res.data?.inWishlist);
            toast.success(res.message);
          } else {
            toast.error(res.message);
            if (res.message.includes("log in")) router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
          }
        });
      }}
      className={cn(
        "flex items-center justify-center gap-2 rounded-full bg-white/90 text-navy shadow-sm ring-1 ring-black/5 transition hover:text-brand",
        withLabel ? "h-11 px-4 text-sm font-medium" : "size-9",
        className,
      )}
    >
      <Heart className={cn("size-4", on && "fill-brand text-brand")} />
      {withLabel && (on ? "Saved" : "Wishlist")}
    </button>
  );
}

/* Per-browser lists in localStorage, read via useSyncExternalStore (no setState-in-effect). */
function subscribeStorage(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("ms-storage", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("ms-storage", cb);
  };
}
function useStoredList(key: string): string[] {
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => {
      try {
        return localStorage.getItem(key) ?? "[]";
      } catch {
        return "[]";
      }
    },
    () => "[]",
  );
  return useMemo(() => {
    try {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);
}
function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new Event("ms-storage"));
  } catch {}
}

const COMPARE_KEY = "ms_compare";
export function readCompare(): string[] {
  try {
    return JSON.parse(localStorage.getItem(COMPARE_KEY) ?? "[]");
  } catch {
    return [];
  }
}
export function CompareButton({ productId, className }: { productId: string; className?: string }) {
  const compare = useStoredList(COMPARE_KEY);
  const on = compare.includes(productId);
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        let list = [...compare];
        if (list.includes(productId)) list = list.filter((x) => x !== productId);
        else {
          if (list.length >= 4) return toast.error("You can compare up to 4 products.");
          list.push(productId);
        }
        writeList(COMPARE_KEY, list);
        toast.success(list.includes(productId) ? "Added to compare" : "Removed from compare", {
          action: { label: "Compare", onClick: () => router.push(`/compare?ids=${list.join(",")}`) },
        });
      }}
      className={cn("flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-navy ring-1 ring-navy/15 hover:bg-navy-50", on && "bg-navy-50", className)}
    >
      <GitCompare className="size-4" /> {on ? "In compare" : "Compare"}
    </button>
  );
}

export function CompareLoader() {
  const router = useRouter();
  useEffect(() => {
    const ids = readCompare();
    if (ids.length) router.replace(`/compare?ids=${ids.join(",")}`);
  }, [router]);
  return null;
}

const RV_KEY = "ms_recent";
export function TrackView({ productId }: { productId: string }) {
  useEffect(() => {
    try {
      const list = (JSON.parse(localStorage.getItem(RV_KEY) ?? "[]") as string[]).filter((x) => x !== productId);
      writeList(RV_KEY, [productId, ...list].slice(0, 12));
    } catch {}
    trackViewAction(productId).catch(() => {});
  }, [productId]);
  return null;
}

export function useRecentlyViewedIds(): string[] {
  return useStoredList(RV_KEY);
}

export function Countdown({ endsAt, className, compact }: { endsAt: string; className?: string; compact?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const end = new Date(endsAt).getTime();
  const diff = Math.max(0, end - (now ?? end));
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff / 3600000) % 24);
  const m = Math.floor((diff / 60000) % 60);
  const s = Math.floor((diff / 1000) % 60);
  if (now !== null && diff === 0) return <span className={className}>Ended</span>;
  const parts = [...(d > 0 ? [[d, "d"]] : []), [h, "h"], [m, "m"], [s, "s"]] as [number, string][];
  if (compact)
    return (
      <span className={cn("font-mono tabular-nums", className)} suppressHydrationWarning>
        {now === null ? "--:--:--" : parts.map(([v, u]) => `${String(v).padStart(2, "0")}${u}`).join(" ")}
      </span>
    );
  return (
    <div className={cn("flex items-center gap-1.5", className)} suppressHydrationWarning>
      {parts.map(([v, u]) => (
        <span key={u} className="grid min-w-11 place-items-center rounded-lg bg-white/95 px-2 py-1 text-center text-navy shadow-sm">
          <span className="font-mono text-lg font-bold tabular-nums leading-none">{now === null ? "--" : String(v).padStart(2, "0")}</span>
          <span className="text-[10px] uppercase text-muted-foreground">{u}</span>
        </span>
      ))}
    </div>
  );
}
