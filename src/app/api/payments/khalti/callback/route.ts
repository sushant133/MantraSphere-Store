import { NextResponse, type NextRequest } from "next/server";
import { khalti } from "@/lib/payments/gateways";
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

  const pidx = sp.get("pidx");
  if (!pidx || pidx !== payment.gatewayRef) {
    await markFailed(String(payment._id), "pidx mismatch");
    return resultRedirect(orderId, "failed", "We could not verify the Khalti response.");
  }
  try {
    // Server-side lookup is the source of truth.
    const res = await khalti.lookup(pidx);
    if (res.status === "Completed" && res.amountPaisa === Math.round(payment.amount * 100)) {
      await markPaymentCompleted(String(payment._id), { gatewayTransactionId: res.transactionId, response: res.raw });
      return resultRedirect(orderId, "paid");
    }
    if (res.status === "Pending" || res.status === "Initiated") {
      payment.status = "pending";
      payment.verificationResponse = res.raw;
      await payment.save();
      return resultRedirect(orderId, "pending", "Khalti reports this payment as pending.");
    }
    await markFailed(String(payment._id), `Khalti status ${res.status}`, res.raw);
    return resultRedirect(orderId, "failed", `Khalti payment ${res.status.toLowerCase()}.`);
  } catch (e) {
    console.error("[khalti]", e);
    return resultRedirect(orderId, "pending", "We are confirming your payment with Khalti.");
  }
}
