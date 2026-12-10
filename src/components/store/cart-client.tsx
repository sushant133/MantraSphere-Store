"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, Plus, Trash2, Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/shared/misc";
import { formatNPR } from "@/lib/format";
import { updateCartItemAction, applyCouponAction } from "@/actions/store";
import type { CartLineView } from "@/services/cart";

export function CartLine({ line }: { line: CartLineView }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = (q: number) =>
    start(async () => {
      const r = await updateCartItemAction(line.productId, line.variantId ?? null, q);
      if (!r.ok) toast.error(r.message);
      router.refresh();
    });
  return (
    <div className="flex gap-4 py-4">
      <Link href={`/products/${line.slug}`} className="size-20 shrink-0 overflow-hidden rounded-xl bg-surface p-1.5 sm:size-24">
        <ProductImage src={line.image} alt={line.name} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={`/products/${line.slug}`} className="line-clamp-2 text-sm font-medium hover:text-brand">
          {line.name}
        </Link>
        {line.variantLabel && <p className="text-xs text-muted-foreground">{line.variantLabel}</p>}
        {line.label && <p className="text-xs font-medium text-brand">{line.label}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex h-9 items-center rounded-full ring-1 ring-navy/15">
            <button className="grid size-9 place-items-center disabled:opacity-40" disabled={pending || line.quantity <= 1} onClick={() => set(line.quantity - 1)} aria-label="Decrease">
              <Minus className="size-3.5" />
            </button>
            <span className="w-7 text-center text-sm font-semibold tabular-nums">{pending ? <Loader2 className="mx-auto size-3.5 animate-spin" /> : line.quantity}</span>
            <button className="grid size-9 place-items-center disabled:opacity-40" disabled={pending || line.quantity >= Math.min(line.available, 99)} onClick={() => set(line.quantity + 1)} aria-label="Increase">
              <Plus className="size-3.5" />
            </button>
          </div>
          <div className="text-right">
            <p className="font-semibold text-navy">{formatNPR(line.lineTotal)}</p>
            {line.finalUnitPrice < line.unitPrice && <p className="text-xs text-muted-foreground line-through">{formatNPR(line.unitPrice * line.quantity)}</p>}
          </div>
          <button className="text-muted-foreground hover:text-destructive" onClick={() => set(0)} disabled={pending} aria-label="Remove item">
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function CouponBox({ current, error }: { current?: string; error?: string }) {
  const [code, setCode] = useState(current ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  const apply = (c: string) =>
    start(async () => {
      const r = await applyCouponAction(c);
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
      router.refresh();
    });
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          apply(code);
        }}
      >
        <div className="relative flex-1">
          <Tag className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code" className="h-10 w-full rounded-lg border pl-9 pr-3 text-sm uppercase" maxLength={40} />
        </div>
        <Button type="submit" variant="outline" className="h-10" disabled={pending || !code}>
          {pending && <Loader2 className="size-4 animate-spin" />} Apply
        </Button>
      </form>
      {current && (
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className={error ? "text-destructive" : "text-emerald-600"}>{error ?? `Code ${current} applied`}</span>
          <button className="text-muted-foreground underline" onClick={() => { setCode(""); apply(""); }}>
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
