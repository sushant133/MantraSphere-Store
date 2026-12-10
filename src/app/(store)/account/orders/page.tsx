import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/order";
import { requireCustomerPage } from "@/lib/auth/guards";
import { formatDate, formatNPR } from "@/lib/format";
import { EmptyState, Pagination, ProductImage, StatusBadge } from "@/components/shared/misc";

export const metadata: Metadata = { title: "My Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/account/orders">) {
  const me = await requireCustomerPage("/account/orders");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  await connectDB();
  const [orders, total] = await Promise.all([
    Order.find({ user: me.id }).sort({ createdAt: -1 }).skip((page - 1) * 10).limit(10).lean(),
    Order.countDocuments({ user: me.id }),
  ]);
  if (!orders.length)
    return <EmptyState icon={Package} title="No orders yet" description="When you place an order it will appear here." action={<Link href="/products" className="rounded-full bg-brand px-5 py-2 text-sm text-white">Start shopping</Link>} />;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">My Orders</h1>
      {orders.map((o) => (
        <Link key={String(o._id)} href={`/account/orders/${o._id}`} className="block rounded-2xl bg-white p-5 ring-1 ring-navy/8 hover:ring-brand">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm">
            <span className="font-semibold text-navy">{o.orderNumber}</span>
            <span className="text-muted-foreground">Placed {formatDate(o.createdAt)}</span>
            <StatusBadge status={o.status} />
            <span className="font-bold">{formatNPR(o.total)}</span>
          </div>
          <div className="mt-3 flex gap-2 overflow-hidden">
            {o.items.slice(0, 5).map((i, k) => (
              <span key={k} className="size-14 shrink-0 rounded-lg bg-surface p-1">
                <ProductImage src={i.image} alt={i.name} />
              </span>
            ))}
            {o.items.length > 5 && <span className="grid size-14 place-items-center rounded-lg bg-surface text-xs">+{o.items.length - 5}</span>}
          </div>
        </Link>
      ))}
      <Pagination page={page} pages={Math.ceil(total / 10)} makeHref={(p) => `/account/orders?page=${p}`} />
    </div>
  );
}
