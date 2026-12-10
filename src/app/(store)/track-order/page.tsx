import type { Metadata } from "next";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/order";
import { ShippingProvider } from "@/models/system";
import { OrderTimeline } from "@/components/store/order-timeline";
import { rateLimit, RateLimitError } from "@/lib/rate-limit";
import { formatNPR } from "@/lib/format";
import { StatusBadge } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Track your order" };

export default async function TrackOrderPage({ searchParams }: PageProps<"/track-order">) {
  const sp = await searchParams;
  const orderNumber = typeof sp.order === "string" ? sp.order.trim().toUpperCase().slice(0, 20) : "";
  const phone = typeof sp.phone === "string" ? sp.phone.trim().slice(0, 20) : "";
  let error: string | null = null;
  let order: Awaited<ReturnType<typeof find>> = null;
  if (orderNumber && phone) {
    try {
      await rateLimit("track", 20, 600);
      order = await find(orderNumber, phone);
      if (!order) error = "We couldn't find an order with that number and phone.";
    } catch (e) {
      error = e instanceof RateLimitError ? e.message : "Something went wrong.";
    }
  }
  const provider = order?.shipment?.provider ? await ShippingProvider.findOne({ name: order.shipment.provider }).lean() : null;
  const trackUrl = provider?.trackingUrlTemplate && order?.shipment?.trackingNumber ? provider.trackingUrlTemplate.replace("{tracking}", encodeURIComponent(order.shipment.trackingNumber)) : null;

  return (
    <div className="container-x max-w-3xl py-10">
      <h1 className="text-2xl font-bold text-navy">Track your order</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter your order number and the phone number used at checkout.</p>
      <form className="mt-5 grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-navy/8 sm:grid-cols-[1fr_1fr_auto]">
        <input name="order" defaultValue={orderNumber} required placeholder="Order no. e.g. MS26000123" className="h-11 rounded-lg border px-3 text-sm uppercase" />
        <input name="phone" defaultValue={phone} required placeholder="Phone number" className="h-11 rounded-lg border px-3 text-sm" />
        <button className="h-11 rounded-lg bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-600">Track</button>
      </form>
      {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {order && (
        <div className="mt-6 space-y-5 rounded-2xl bg-white p-5 ring-1 ring-navy/8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-navy">Order {order.orderNumber}</p>
            <StatusBadge status={order.status} />
          </div>
          <OrderTimeline status={order.status} timeline={JSON.parse(JSON.stringify(order.timeline))} />
          {order.shipment?.trackingNumber && (
            <p className="text-sm">
              Courier: <b>{order.shipment.provider}</b> · Tracking no. <b>{order.shipment.trackingNumber}</b>{" "}
              {trackUrl && (
                <a href={trackUrl} target="_blank" rel="noopener noreferrer" className="text-brand underline">
                  Track with courier
                </a>
              )}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {order.items.length} item(s) · {formatNPR(order.total)} · {order.paymentMethod.toUpperCase().replace("_", " ")}
          </p>
        </div>
      )}
    </div>
  );
}

async function find(orderNumber: string, phone: string) {
  await connectDB();
  const digits = phone.replace(/\D/g, "").slice(-10);
  const order = await Order.findOne({ orderNumber }).lean();
  if (!order || order.customer?.phone.replace(/\D/g, "").slice(-10) !== digits) return null;
  return order;
}
