import { NextResponse, type NextRequest } from "next/server";
import { esewa } from "@/lib/payments/gateways";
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

  if (sp.get("failed")) {
    await markFailed(String(payment._id), "Cancelled or failed at eSewa");
    return resultRedirect(orderId, "failed", "Payment was not completed on eSewa.");
  }

  const data = sp.get("data");
  const decoded = data ? esewa.decodeCallback(data) : null;
  if (!decoded || decoded.transaction_uuid !== payment.gatewayRef) {
    await markFailed(String(payment._id), "Invalid eSewa signature");
    return resultRedirect(orderId, "failed", "We could not verify the eSewa response.");
  }
  try {
    // Never trust the redirect alone — confirm with eSewa's status API.
    const status = await esewa.checkStatus(payment.gatewayRef!, payment.amount);
    if (!status.complete) {
      await markFailed(String(payment._id), "eSewa status not COMPLETE", status.raw);
      return resultRedirect(orderId, "failed", "eSewa has not confirmed this payment.");
    }
    await markPaymentCompleted(String(payment._id), { gatewayTransactionId: status.refId ?? decoded.transaction_code, response: status.raw });
    return resultRedirect(orderId, "paid");
  } catch (e) {
    console.error("[esewa]", e);
    payment.status = "pending";
    await payment.save();
    return resultRedirect(orderId, "pending", "We are confirming your payment with eSewa.");
  }
}
