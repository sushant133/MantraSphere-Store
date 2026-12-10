import "server-only";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Payment, Order } from "@/models/order";
import { orderAccessToken } from "@/services/orders";
import { appUrl } from "@/lib/email";

export async function loadPayment(pid: string | null) {
  if (!pid || !/^[a-f0-9]{24}$/i.test(pid)) return null;
  await connectDB();
  const payment = await Payment.findById(pid);
  if (!payment) return null;
  const order = await Order.findById(payment.order).lean();
  if (!order) return null;
  return { payment, order };
}

export function resultRedirect(orderId: string, status: "paid" | "failed" | "pending", message?: string) {
  const qs = new URLSearchParams({ order: orderId, t: orderAccessToken(orderId), payment: status });
  if (message) qs.set("msg", message.slice(0, 140));
  return NextResponse.redirect(appUrl(`/order/confirmation?${qs}`));
}

export async function markFailed(paymentId: string, reason: string, response?: unknown) {
  await Payment.updateOne({ _id: paymentId, status: { $in: ["initiated", "pending"] } }, { status: "failed", failureReason: reason, verificationResponse: response });
}
