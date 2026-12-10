import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Order, ReturnRequest, Payment } from "@/models/order";
import { requireCustomerPage } from "@/lib/auth/guards";
import { formatDate, formatNPR } from "@/lib/format";
import { ProductImage, StatusBadge } from "@/components/shared/misc";
import { OrderTimeline } from "@/components/store/order-timeline";
import { ReturnRequestForm } from "@/components/store/account-forms";
import { RetryPayment } from "@/components/store/pay-actions";
import { orderAccessToken } from "@/services/orders";
import { isWithinDays } from "@/lib/format";

export const metadata: Metadata = { title: "Order details" };

export default async function OrderDetailPage({ params }: PageProps<"/account/orders/[id]">) {
  const { id } = await params;
  const me = await requireCustomerPage(`/account/orders/${id}`);
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  // Ownership check: customers can only ever load their own orders.
  const order = await Order.findOne({ _id: id, user: me.id }).lean();
  if (!order) notFound();
  const [requests, payment] = await Promise.all([
    ReturnRequest.find({ order: order._id }).sort({ createdAt: -1 }).lean(),
    Payment.findOne({ order: order._id }).sort({ createdAt: -1 }).lean(),
  ]);
  const delivered = order.status === "delivered";
  const deliveredAt = order.shipment?.deliveredAt ?? order.updatedAt;
  const canReturn = delivered && isWithinDays(deliveredAt, 7);
  const canCancel = ["pending", "confirmed", "processing"].includes(order.status);
  const hasPending = requests.some((r) => r.status === "pending");
  const a = order.shippingAddress;
  const online = ["esewa", "khalti", "fonepay"].includes(order.paymentMethod);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/account/orders" className="text-sm text-muted-foreground hover:text-brand">← All orders</Link>
          <h1 className="text-xl font-bold text-navy">Order {order.orderNumber}</h1>
          <p className="text-sm text-muted-foreground">Placed {formatDate(order.createdAt, true)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={order.status} />
          <StatusBadge status={order.paymentStatus} />
          {order.invoice && (
            <a href={`/api/invoices/${order._id}`} target="_blank" className="rounded-full px-3 py-1 text-sm text-navy ring-1 ring-navy/20 hover:bg-surface">
              Invoice PDF
            </a>
          )}
        </div>
      </div>
      {online && order.paymentStatus !== "paid" && !["cancelled", "rejected"].includes(order.status) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200">
          <span>Payment {payment?.status === "failed" ? "failed" : "is pending"} for this order.</span>
          <RetryPayment orderId={id} token={orderAccessToken(id)} label="Pay now" />
        </div>
      )}
      <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
        <OrderTimeline status={order.status} timeline={JSON.parse(JSON.stringify(order.timeline))} />
        {order.shipment?.trackingNumber && (
          <p className="mt-4 text-sm">
            Shipped via <b>{order.shipment.provider}</b>, tracking no. <b>{order.shipment.trackingNumber}</b>
          </p>
        )}
      </section>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
          <h2 className="mb-3 font-semibold text-navy">Items</h2>
          <ul className="divide-y">
            {order.items.map((i) => (
              <li key={String(i._id)} className="flex gap-3 py-3">
                <span className="size-16 shrink-0 rounded-lg bg-surface p-1"><ProductImage src={i.image} alt={i.name} /></span>
                <div className="flex-1 text-sm">
                  <p className="font-medium">{i.name}</p>
                  {i.variantLabel && <p className="text-xs text-muted-foreground">{i.variantLabel}</p>}
                  {i.discountLabel && <p className="text-xs text-brand">{i.discountLabel}</p>}
                  <p className="text-xs text-muted-foreground">Qty {i.quantity} × {formatNPR(i.finalUnitPrice)}</p>
                </div>
                <p className="text-sm font-semibold">{formatNPR(i.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatNPR(order.subtotal)}</dd></div>
            {order.productDiscount > 0 && <div className="flex justify-between text-emerald-600"><dt>Offer discounts</dt><dd>− {formatNPR(order.productDiscount)}</dd></div>}
            {order.cartDiscount > 0 && <div className="flex justify-between text-emerald-600"><dt>Cart offer</dt><dd>− {formatNPR(order.cartDiscount)}</dd></div>}
            {order.couponDiscount > 0 && <div className="flex justify-between text-emerald-600"><dt>Coupon {order.coupon?.code}</dt><dd>− {formatNPR(order.couponDiscount)}</dd></div>}
            <div className="flex justify-between"><dt>Delivery</dt><dd>{order.shippingFee ? formatNPR(order.shippingFee) : "FREE"}</dd></div>
            {order.taxAmount > 0 && <div className="flex justify-between text-muted-foreground"><dt>VAT {order.taxInclusive ? "(included)" : ""}</dt><dd>{formatNPR(order.taxAmount)}</dd></div>}
            <div className="flex justify-between border-t pt-2 text-base font-bold text-navy"><dt>Total</dt><dd>{formatNPR(order.total)}</dd></div>
          </dl>
        </section>
        <div className="space-y-5">
          <section className="rounded-2xl bg-white p-5 text-sm ring-1 ring-navy/8">
            <h2 className="mb-2 font-semibold text-navy">Delivery address</h2>
            <p className="font-medium">{order.customer?.name}</p>
            <p>{a.street}, Ward {a.ward}</p>
            <p>{a.municipality}, {a.district}</p>
            <p>{a.province}</p>
            {a.landmark && <p className="text-muted-foreground">Near {a.landmark}</p>}
            <p className="mt-1">{order.customer?.phone}</p>
            <p className="mt-3 text-muted-foreground">Payment: {order.paymentMethod.replace("_", " ").toUpperCase()}</p>
          </section>
          <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
            <h2 className="mb-3 font-semibold text-navy">Need help with this order?</h2>
            {requests.map((r) => (
              <div key={String(r._id)} className="mb-3 rounded-lg bg-surface p-3 text-sm">
                <div className="flex justify-between"><span className="capitalize">{r.type}</span><StatusBadge status={r.status} /></div>
                <p className="mt-1 text-muted-foreground">{r.reason}</p>
                {r.adminNote && <p className="mt-1 text-xs">Response: {r.adminNote}</p>}
              </div>
            ))}
            {!hasPending && (canCancel || canReturn) ? (
              <ReturnRequestForm orderId={id} canCancel={canCancel} canReturn={canReturn} />
            ) : !hasPending ? (
              <p className="text-sm text-muted-foreground">Contact our support team for help with this order.</p>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
