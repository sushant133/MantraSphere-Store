import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingCart, AlertTriangle } from "lucide-react";
import { buildCartView } from "@/services/cart";
import { getCustomer } from "@/lib/auth/session";
import { CartLine, CouponBox } from "@/components/store/cart-client";
import { TotalsTable } from "@/components/store/order-summary";
import { EmptyState } from "@/components/shared/misc";
import { RecentlyViewedStrip } from "@/components/store/recently-viewed";

export const metadata: Metadata = { title: "Your Cart", robots: { index: false } };

export default async function CartPage() {
  const customer = await getCustomer();
  const view = await buildCartView({ who: { userId: customer?.id, email: customer?.email } });
  if (!view.lines.length) {
    return (
      <div className="container-x py-10">
        {view.issues.length > 0 && <Issues issues={view.issues} />}
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          description="Browse our latest electronics and home appliances and add something you love."
          action={<Link href="/products" className="rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white">Start shopping</Link>}
        />
        <RecentlyViewedStrip />
      </div>
    );
  }
  return (
    <div className="container-x py-6">
      <h1 className="mb-5 text-2xl font-bold text-navy">Shopping Cart ({view.count})</h1>
      {view.issues.length > 0 && <Issues issues={view.issues} />}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="divide-y rounded-2xl bg-white px-5 ring-1 ring-navy/8">
          {view.lines.map((l) => (
            <CartLine key={l.key} line={l} />
          ))}
        </div>
        <aside className="h-fit space-y-4 rounded-2xl bg-white p-5 ring-1 ring-navy/8 lg:sticky lg:top-40">
          <CouponBox current={view.couponCode} error={view.couponError} />
          <TotalsTable t={view.totals} shippingKnown={false} couponCode={view.couponCode} />
          <Link href="/checkout" className="grid h-12 place-items-center rounded-full bg-brand font-semibold text-white hover:bg-brand-600">
            Proceed to checkout
          </Link>
          <Link href="/products" className="block text-center text-sm text-navy hover:text-brand">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  );
}

function Issues({ issues }: { issues: string[] }) {
  return (
    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
      {issues.map((i, k) => (
        <p key={k} className="flex gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {i}
        </p>
      ))}
    </div>
  );
}
