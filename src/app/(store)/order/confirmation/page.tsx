import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Order, Payment } from "@/models/order";
import { getCustomer } from "@/lib/auth/session";
import { verifyOrderAccessToken } from "@/services/orders";
import { getSettings } from "@/services/settings";
import { formatNPR } from "@/lib/format";
import { RetryPayment, BankReferenceForm } from "@/components/store/pay-actions";
import { StatusBadge } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Order confirmation", robots: { index: false } };

export default async function ConfirmationPage({ searchParams }: PageProps<"/order/confirmation">) {
  const sp = await searchParams;
  const id = String(sp.order ?? "");
  const token = String(sp.t ?? "");
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const order = await Order.findById(id).lean();
  if (!order) notFound();
  const customer = await getCustomer();
  const owns = customer && order.user && String(order.user) === customer.id;
  if (!owns && !verifyOrderAccessToken(id, token)) notFound();
  const payment = await Payment.findOne({ order: order._id }).sort({ createdAt: -1 }).lean();
  const settings = await getSettings();
  const online = ["esewa", "khalti", "fonepay"].includes(order.paymentMethod);
  const paid = order.paymentStatus === "paid";
  const failed = sp.payment === "failed" || payment?.status === "failed";
  const pendingPay = online && !paid && !failed;

  return (
    <div className="container-x max-w-3xl py-10">
      <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-navy/8 sm:p-10">
        {failed && online ? (
          <XCircle className="mx-auto size-14 text-rose-500" />
        ) : pendingPay ? (
          <Clock className="mx-auto size-14 text-amber-500" />
        ) : (
          <CheckCircle2 className="mx-auto size-14 text-emerald-500" />
        )}
        <h1 className="mt-4 text-2xl font-bold text-navy">
          {failed && online ? "Payment not completed" : pendingPay ? "Awaiting payment confirmation" : "Thank you! Your order is placed."}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Order <span className="font-semibold text-navy">{order.orderNumber}</span> · {formatNPR(order.total)} · <StatusBadge status={order.paymentStatus} />
        </p>
        {typeof sp.msg === "string" && <p className="mt-2 text-sm text-muted-foreground">{sp.msg}</p>}
        {online && !paid && (
          <div className="mt-6">
            <RetryPayment orderId={id} token={token} label={failed ? "Try paying again" : "Complete payment"} />
            <p className="mt-2 text-xs text-muted-foreground">Your items are reserved. Unpaid online orders may be cancelled by our team.</p>
          </div>
        )}
        {order.paymentMethod === "bank_transfer" && !paid && (
          <div className="mx-auto mt-6 max-w-md text-left">
            <p className="mb-2 whitespace-pre-line rounded-lg bg-surface p-3 text-xs">{settings.payments?.bank_transfer?.instructions ?? "Please contact us for bank details."}</p>
            <BankReferenceForm orderId={id} token={token} current={payment?.bankReference ?? undefined} />
          </div>
        )}
        {order.paymentMethod === "cod" && <p className="mt-4 text-sm">Please keep {formatNPR(order.total)} ready in cash at delivery.</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {owns ? (
            <Link href={`/account/orders/${id}`} className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">View order</Link>
          ) : (
            <Link href={`/track-order?order=${order.orderNumber}`} className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">Track order</Link>
          )}
          <Link href="/products" className="rounded-full px-5 py-2.5 text-sm font-semibold text-navy ring-1 ring-navy/20">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}
