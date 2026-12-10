import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { connectDB } from "@/lib/db";
import { ReturnRequest } from "@/models/order";
import { requireCustomerPage } from "@/lib/auth/guards";
import { formatDate, formatNPR } from "@/lib/format";
import { EmptyState, StatusBadge } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Returns & Cancellations" };

export default async function ReturnsPage() {
  const me = await requireCustomerPage("/account/returns");
  await connectDB();
  const list = await ReturnRequest.find({ user: me.id }).sort({ createdAt: -1 }).populate<{ order: { orderNumber: string; _id: unknown } | null }>("order", "orderNumber").lean();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Returns & Cancellations</h1>
      <p className="text-sm text-muted-foreground">To request a return or cancellation, open the order from <Link href="/account/orders" className="text-brand">My Orders</Link>.</p>
      {!list.length && <EmptyState icon={RotateCcw} title="No requests" description="You haven't requested any returns or cancellations." />}
      {list.map((r) => (
        <div key={String(r._id)} className="rounded-2xl bg-white p-5 text-sm ring-1 ring-navy/8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold capitalize text-navy">{r.type} · {r.order ? <Link href={`/account/orders/${r.order._id}`} className="text-brand">{r.order.orderNumber}</Link> : "—"}</span>
            <StatusBadge status={r.status} />
          </div>
          <p className="mt-2">{r.reason}</p>
          {r.adminNote && <p className="mt-1 text-muted-foreground">Our response: {r.adminNote}</p>}
          {r.refundAmount ? <p className="mt-1 text-emerald-600">Refund: {formatNPR(r.refundAmount)}</p> : null}
          <p className="mt-2 text-xs text-muted-foreground">Requested {formatDate(r.createdAt, true)}</p>
        </div>
      ))}
    </div>
  );
}
