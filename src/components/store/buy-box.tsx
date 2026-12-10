"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, Plus, ShoppingCart, Zap, Loader2, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/shared/misc";
import { addToCartAction, requestStockAlertAction } from "@/actions/store";
import { WishlistButton, CompareButton, Countdown } from "./client-bits";
import { cn } from "@/lib/utils";

export type BuyVariant = { id: string; color?: string; size?: string; stock: number; regularPrice: number; finalPrice: number; label?: string };

export function BuyBox(props: {
  productId: string;
  hasVariants: boolean;
  variants: BuyVariant[];
  stock: number;
  regularPrice: number;
  finalPrice: number;
  discountLabel?: string;
  flashEndsAt?: string;
  flashRemaining?: number;
  wishlisted: boolean;
  defaultEmail?: string;
}) {
  const colors = useMemo(() => [...new Set(props.variants.map((v) => v.color).filter(Boolean))] as string[], [props.variants]);
  const sizes = useMemo(() => [...new Set(props.variants.map((v) => v.size).filter(Boolean))] as string[], [props.variants]);
  const first = props.variants.find((v) => v.stock > 0) ?? props.variants[0];
  const [color, setColor] = useState(first?.color);
  const [size, setSize] = useState(first?.size);
  const [qty, setQty] = useState(1);
  const [email, setEmail] = useState(props.defaultEmail ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();

  const variant = props.hasVariants ? props.variants.find((v) => (v.color ?? undefined) === color && (v.size ?? undefined) === size) : undefined;
  const stock = props.hasVariants ? (variant?.stock ?? 0) : props.stock;
  const finalPrice = variant?.finalPrice ?? props.finalPrice;
  const regular = variant?.regularPrice ?? props.regularPrice;
  const label = variant?.label ?? props.discountLabel;

  const add = (buyNow: boolean) =>
    start(async () => {
      const res = await addToCartAction(props.productId, variant?.id ?? null, qty);
      if (!res.ok) return void toast.error(res.message);
      if (buyNow) router.push("/checkout");
      else {
        toast.success("Added to cart", { action: { label: "View cart", onClick: () => router.push("/cart") } });
        router.refresh();
      }
    });

  return (
    <div className="space-y-5">
      {props.flashEndsAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-brand to-brand-600 px-4 py-3 text-white">
          <span className="flex items-center gap-2 font-semibold">
            <Zap className="size-5 fill-white" /> Flash Sale {props.flashRemaining != null && <span className="text-xs font-normal">({props.flashRemaining} left)</span>}
          </span>
          <Countdown endsAt={props.flashEndsAt} compact className="text-sm font-semibold" />
        </div>
      )}
      <div>
        <Price final={finalPrice} original={regular} size="lg" />
        {label && !props.flashEndsAt && <p className="mt-1 text-sm font-medium text-brand">{label}</p>}
        <p className="mt-1 text-xs text-muted-foreground">Inclusive of all applicable taxes</p>
      </div>

      {colors.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">
            Colour: <span className="text-muted-foreground">{color}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => {
              const any = props.variants.some((v) => v.color === c && v.stock > 0);
              return (
                <button key={c} onClick={() => setColor(c)} className={cn("rounded-full px-4 py-1.5 text-sm ring-1", c === color ? "bg-navy text-white ring-navy" : "ring-navy/20 hover:ring-navy", !any && "opacity-40 line-through")}>
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {sizes.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">
            Size / capacity: <span className="text-muted-foreground">{size}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const ok = props.variants.some((v) => v.size === s && (colors.length === 0 || v.color === color) && v.stock > 0);
              return (
                <button key={s} onClick={() => setSize(s)} className={cn("min-w-12 rounded-lg px-3 py-1.5 text-sm ring-1", s === size ? "bg-navy text-white ring-navy" : "ring-navy/20 hover:ring-navy", !ok && "opacity-40")}>
                  {s}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className={cn("text-sm font-medium", stock > 0 ? "text-emerald-600" : "text-rose-600")}>
        {props.hasVariants && !variant ? "This combination is unavailable" : stock > 10 ? "In stock" : stock > 0 ? `Only ${stock} left in stock — order soon` : "Out of stock"}
      </p>

      {stock > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-11 items-center rounded-full ring-1 ring-navy/20">
            <button className="grid size-11 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">
              <Minus className="size-4" />
            </button>
            <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{qty}</span>
            <button className="grid size-11 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.min(stock, 99, q + 1))} disabled={qty >= Math.min(stock, 99)} aria-label="Increase quantity">
              <Plus className="size-4" />
            </button>
          </div>
          <Button size="lg" className="h-11 flex-1 rounded-full bg-navy px-6 hover:bg-navy-700" disabled={pending} onClick={() => add(false)}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />} Add to cart
          </Button>
          <Button size="lg" className="h-11 flex-1 rounded-full bg-brand px-6 hover:bg-brand-600" disabled={pending} onClick={() => add(true)}>
            Buy now
          </Button>
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await requestStockAlertAction(props.productId, email);
              if (r.ok) toast.success(r.message);
              else toast.error(r.message);
            });
          }}
        >
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email me when available" className="h-11 flex-1 rounded-full border px-4 text-sm" />
          <Button type="submit" className="h-11 rounded-full bg-navy px-5" disabled={pending}>
            <Bell className="size-4" /> Notify me
          </Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        <WishlistButton productId={props.productId} initial={props.wishlisted} withLabel className="ring-navy/15" />
        <CompareButton productId={props.productId} />
      </div>
    </div>
  );
}
