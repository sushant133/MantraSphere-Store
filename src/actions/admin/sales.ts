"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Order, Payment, Invoice, ReturnRequest, ORDER_STATUSES, type OrderStatus } from "@/models/order";
import { User } from "@/models/user";
import { requirePermission } from "@/lib/auth/guards";
import { revokeAllSessions } from "@/lib/auth/session";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { changeOrderStatus, markPaymentCompleted } from "@/services/orders";
import { nextInvoiceNumber, fiscalYearLabel } from "@/lib/counter";
import { getSettings } from "@/services/settings";
import { audit } from "@/lib/audit";
import { notifyCustomer } from "@/lib/notify";
import { nepalPhone, optStr, reqStr } from "@/lib/validations";
import { isProtectedDemoEmail } from "@/lib/demo";

/* --------------------------------- Orders --------------------------------- */

export async function updateOrderStatusAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = z
      .object({ orderId: z.string(), status: z.enum(ORDER_STATUSES), note: optStr(500), provider: optStr(80), trackingNumber: optStr(80) })
      .parse(formToObject(fd));
    assertObjectId(data.orderId, "order");
    const action = data.status === "confirmed" ? "approve" : data.status === "rejected" ? "reject" : "edit";
    const actor = await requirePermission("orders", action);
    if (data.status === "shipped" && !data.trackingNumber) throw new UserError("Enter the courier tracking number to mark as shipped.");
    const res = await changeOrderStatus(data.orderId, data.status as OrderStatus, { by: actor.id, note: data.note, provider: data.provider, trackingNumber: data.trackingNumber });
    await audit(actor, { action: "status_change", module: "orders", recordId: data.orderId, summary: `${res.before.status} → ${data.status}${data.note ? `: ${data.note}` : ""}`, before: res.before, after: res.after });
    revalidatePath("/", "layout");
    return { ok: true, message: `Order marked ${data.status.replace(/_/g, " ")}` };
  });
}

export async function generateInvoiceAction(orderId: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(orderId, "order");
    const actor = await requirePermission("invoices", "create");
    await connectDB();
    const order = await Order.findById(orderId);
    if (!order) throw new UserError("Order not found.");
    if (order.invoice) return { ok: true, message: "Invoice already exists." };
    if (["cancelled", "rejected"].includes(order.status)) throw new UserError("Cannot invoice a cancelled order.");
    const s = await getSettings();
    if (!s.company?.name || !s.company?.pan) throw new UserError("Set the company name and PAN number in Settings → Company & Tax before issuing invoices.");
    const fy = fiscalYearLabel(order.createdAt);
    const invoice = await Invoice.create({
      invoiceNumber: await nextInvoiceNumber(fy),
      order: order._id,
      company: { name: s.company.name, address: s.company.address, pan: s.company.pan, vatNumber: s.company.vatNumber, phone: s.company.phone, email: s.company.email },
      vatRegistered: !!s.tax?.vatRegistered,
      by: actor.id,
    });
    order.invoice = invoice._id;
    await order.save();
    await audit(actor, { action: "create", module: "invoices", recordId: String(invoice._id), summary: `Invoice ${invoice.invoiceNumber} for ${order.orderNumber}` });
    revalidatePath("/", "layout");
    return { ok: true, message: `Invoice ${invoice.invoiceNumber} generated` };
  });
}

/* -------------------------------- Payments --------------------------------- */

export async function verifyPaymentAction(paymentId: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(paymentId, "payment");
    const actor = await requirePermission("payments", "approve");
    await connectDB();
    const p = await Payment.findById(paymentId).lean();
    if (!p) throw new UserError("Payment not found.");
    if (!["cod", "bank_transfer"].includes(p.method)) {
      throw new UserError("Online gateway payments are verified automatically with the gateway and cannot be marked paid manually.");
    }
    const done = await markPaymentCompleted(paymentId, { by: actor.id, response: { manual: true, by: actor.name } });
    if (!done) throw new UserError("Payment is not awaiting verification.");
    await audit(actor, { action: "verify_payment", module: "payments", recordId: paymentId, summary: `${p.method} ${p.amount} verified manually` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Payment marked as received" };
  });
}

export async function refundPaymentAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = z.object({ paymentId: z.string(), amount: z.coerce.number().positive("Enter an amount"), reason: reqStr("Reason", 300), reference: optStr(100) }).parse(formToObject(fd));
    assertObjectId(data.paymentId, "payment");
    const actor = await requirePermission("payments", "edit");
    await connectDB();
    const p = await Payment.findById(data.paymentId);
    if (!p) throw new UserError("Payment not found.");
    if (!["completed", "partially_refunded"].includes(p.status)) throw new UserError("Only completed payments can be refunded.");
    const refunded = p.refunds.reduce((s, r) => s + (r.amount ?? 0), 0);
    if (refunded + data.amount > p.amount + 0.001) throw new UserError(`Refund exceeds the remaining amount (Rs. ${p.amount - refunded}).`);
    p.refunds.push({ amount: data.amount, reason: data.reason, reference: data.reference, at: new Date(), by: new mongoose.Types.ObjectId(actor.id) });
    const full = refunded + data.amount >= p.amount - 0.001;
    p.status = full ? "refunded" : "partially_refunded";
    await p.save();
    await Order.updateOne({ _id: p.order }, { paymentStatus: full ? "refunded" : "partially_refunded", $push: { timeline: { status: "refund", note: `Refund Rs. ${data.amount}: ${data.reason}`, at: new Date(), by: actor.id } } });
    const order = await Order.findById(p.order).select("user orderNumber").lean();
    if (order?.user) await notifyCustomer(String(order.user), "refund", `Refund processed for ${order.orderNumber}`, `Rs. ${data.amount} — ${data.reason}`, `/account/orders/${order._id}`);
    await audit(actor, { action: "refund", module: "payments", recordId: data.paymentId, summary: `Refunded Rs. ${data.amount} (${data.reason})`, before: { refunded }, after: { refunded: refunded + data.amount } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Refund recorded. Complete the transfer in the gateway/bank portal if not already done." };
  });
}

/* ------------------------- Returns & cancellations ------------------------- */

export async function handleReturnAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = z
      .object({ id: z.string(), decision: z.enum(["approved", "rejected", "completed"]), adminNote: optStr(500), refundAmount: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().min(0).optional()) })
      .parse(formToObject(fd));
    assertObjectId(data.id);
    const actor = await requirePermission("returns", data.decision === "rejected" ? "reject" : "approve");
    await connectDB();
    const rr = await ReturnRequest.findById(data.id);
    if (!rr) throw new UserError("Request not found.");
    if (rr.status === "completed" || rr.status === "rejected") throw new UserError("This request is already closed.");
    if (data.decision === "completed" && rr.status !== "approved") throw new UserError("Approve the request before completing it.");
    const before = { status: rr.status };
    rr.status = data.decision;
    rr.adminNote = data.adminNote;
    rr.handledBy = new mongoose.Types.ObjectId(actor.id);
    if (data.refundAmount != null) rr.refundAmount = data.refundAmount;
    await rr.save();

    if (rr.type === "cancellation" && data.decision === "approved") {
      await changeOrderStatus(String(rr.order), "cancelled", { by: actor.id, note: `Cancelled at customer's request${data.adminNote ? `: ${data.adminNote}` : ""}`, force: true });
      rr.status = "completed";
      await rr.save();
    }
    if (rr.type === "return" && data.decision === "completed") {
      // Items received back → restock and mark order returned.
      await changeOrderStatus(String(rr.order), "returned", { by: actor.id, note: data.adminNote ?? "Return received" });
    }
    if (rr.user) await notifyCustomer(String(rr.user), "return_update", `Your ${rr.type} request was ${rr.status}`, data.adminNote, `/account/returns`);
    await audit(actor, { action: `${rr.type}_${data.decision}`, module: "returns", recordId: data.id, before, after: { status: rr.status, refundAmount: rr.refundAmount } });
    revalidatePath("/", "layout");
    return { ok: true, message: `Request ${rr.status}` };
  });
}

/* -------------------------------- Customers -------------------------------- */

export async function setCustomerBlockedAction(id: string, blocked: boolean): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("customers", "edit");
    await connectDB();
    const existing = await User.findOne({ _id: id, kind: "customer" }).select("email").lean();
    if (existing && blocked && isProtectedDemoEmail(existing.email)) throw new UserError("The demo customer cannot be blocked on this demo website.");
    const u = await User.findOneAndUpdate({ _id: id, kind: "customer" }, { status: blocked ? "blocked" : "active" }).lean();
    if (!u) throw new UserError("Customer not found.");
    if (blocked) await revokeAllSessions(id);
    await audit(actor, { action: blocked ? "block" : "unblock", module: "customers", recordId: id, summary: u.email, before: { status: u.status }, after: { status: blocked ? "blocked" : "active" } });
    revalidatePath("/", "layout");
    return { ok: true, message: blocked ? "Customer blocked" : "Customer unblocked" };
  });
}

export async function updateCustomerAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = z.object({ id: z.string(), name: reqStr("Name", 100), phone: nepalPhone, email: z.string().trim().toLowerCase().email() }).parse(formToObject(fd));
    assertObjectId(data.id);
    const actor = await requirePermission("customers", "edit");
    await connectDB();
    const before = await User.findOne({ _id: data.id, kind: "customer" }).lean();
    if (!before) throw new UserError("Customer not found.");
    if (isProtectedDemoEmail(before.email) && data.email !== before.email) throw new UserError("The demo customer email is locked on this demo website.");
    await User.updateOne({ _id: data.id }, { name: data.name, phone: data.phone, email: data.email });
    await audit(actor, { action: "update", module: "customers", recordId: data.id, before: { name: before.name, phone: before.phone, email: before.email }, after: { name: data.name, phone: data.phone, email: data.email } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Customer updated" };
  });
}

export async function deleteCustomerAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("customers", "delete");
    await connectDB();
    const u = await User.findOne({ _id: id, kind: "customer" });
    if (!u) throw new UserError("Customer not found.");
    if (await Order.exists({ user: id })) throw new UserError("Customer has orders; block the account instead of deleting it.");
    await revokeAllSessions(id);
    await u.deleteOne();
    await audit(actor, { action: "delete", module: "customers", recordId: id, summary: u.email });
    return { ok: true, message: "Customer deleted", redirect: "../customers" };
  });
}
