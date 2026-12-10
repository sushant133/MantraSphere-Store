import { NextResponse, type NextRequest } from "next/server";
import { fonepay } from "@/lib/payments/gateways";
import { loadPayment, resultRedirect, markFailed } from "@/lib/payments/callback";
import { markPaymentCompleted } from "@/services/orders";
import { appUrl } from "@/lib/email";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ctx = await loadPayment(sp.get("pid"));
  if (!ctx) return NextResponse.redirect(appUrl("/"));
  const { payment, order } = ctx;
  const orderId = String(order._id);
  if (payment.status === "completed") return resultRedirect(orderId, "paid");

  const prn = sp.get("PRN");
  const ps = sp.get("PS");
  const uid = sp.get("UID");
  const bid = sp.get("BC") ?? sp.get("BID") ?? "";
  if (!prn || prn !== payment.gatewayRef || ps !== "true" || !uid) {
    await markFailed(String(payment._id), "Fonepay returned failure", Object.fromEntries(sp));
    return resultRedirect(orderId, "failed", "Fonepay payment was not completed.");
  }
  try {
    const v = await fonepay.verify({ prn, amount: payment.amount, bid, uid });
    if (!v.success) {
      await markFailed(String(payment._id), "Fonepay verification failed", v.raw);
      return resultRedirect(orderId, "failed", "Fonepay could not verify this payment.");
    }
    await markPaymentCompleted(String(payment._id), { gatewayTransactionId: uid, response: v.raw });
    return resultRedirect(orderId, "paid");
  } catch (e) {
    console.error("[fonepay]", e);
    return resultRedirect(orderId, "pending", "We are confirming your payment with Fonepay.");
  }
}
