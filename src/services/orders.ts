import "server-only";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { connectDB, withTransaction } from "@/lib/db";
import { Product } from "@/models/catalog";
import { FlashSale, Coupon } from "@/models/marketing";
import { Order, Payment, type OrderStatus, type PaymentMethod } from "@/models/order";
import { Cart } from "@/models/customer";
import { nextOrderNumber } from "@/lib/counter";
import { UserError } from "@/lib/action";
import { notifyStaff, notifyCustomer } from "@/lib/notify";
import { sendEmail, appUrl } from "@/lib/email";
import { formatNPR } from "@/lib/format";
import { buildCartView, getCartDoc } from "./cart";
import { getSettings, availablePaymentMethods } from "./settings";
import { getFlashItemMap } from "./promotions";

/* ------------------------- Guest order access token ------------------------ */

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (min 32 chars).");
  return s;
}
export function orderAccessToken(orderId: string): string {
  return crypto.createHmac("sha256", secret()).update(`order:${orderId}`).digest("base64url").slice(0, 32);
}
export function verifyOrderAccessToken(orderId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = orderAccessToken(orderId);
  return expected.length === token.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

export { adjustStock } from "./stock";
import { adjustStock } from "./stock";

/* -------------------------------- Checkout -------------------------------- */

export type CheckoutInput = {
  name: string;
  phone: string;
  email?: string;
  province: string;
  district: string;
  municipality: string;
  ward: number;
  street: string;
  landmark?: string;
  notes?: string;
  paymentMethod: PaymentMethod;
  couponCode?: string;
};

export async function placeOrder(input: CheckoutInput, customer: { id: string; email: string } | null, ip: string) {
  await connectDB();
  const settings = await getSettings();
  const email = input.email || customer?.email;
  const view = await buildCartView({
    couponCode: input.couponCode || null,
    province: input.province,
    district: input.district,
    who: { userId: customer?.id, email, phone: input.phone },
  });
  if (!view.lines.length) throw new UserError("Your cart is empty.");
  if (view.issues.length) throw new UserError(view.issues.join(" ") + " Please review your cart.");
  if (input.couponCode && view.couponError) throw new UserError(view.couponError);

  const methods = availablePaymentMethods(settings).map((m) => m.id);
  if (!methods.includes(input.paymentMethod)) throw new UserError("Selected payment method is not available.");
  const t = view.totals;
  if (input.paymentMethod === "cod" && settings.payments?.cod?.maxOrderAmount && t.total > settings.payments.cod.maxOrderAmount) {
    throw new UserError(`Cash on Delivery is available for orders up to ${formatNPR(settings.payments.cod.maxOrderAmount)}.`);
  }

  // Per-customer flash sale limits.
  const flashMap = await getFlashItemMap();
  for (const l of view.lines.filter((x) => x.flashSaleId)) {
    const f = flashMap.get(l.productId);
    if (!f?.perCustomerLimit) continue;
    const identity: Record<string, unknown>[] = [{ "customer.phone": input.phone }];
    if (customer) identity.push({ user: new mongoose.Types.ObjectId(customer.id) });
    if (email) identity.push({ "customer.email": email.toLowerCase() });
    const prev = await Order.aggregate([
      { $match: { $or: identity, status: { $nin: ["cancelled", "rejected"] } } },
      { $unwind: "$items" },
      { $match: { "items.flashSale": new mongoose.Types.ObjectId(f.flashSaleId), "items.product": new mongoose.Types.ObjectId(l.productId) } },
      { $group: { _id: null, qty: { $sum: "$items.quantity" } } },
    ]);
    const already = prev[0]?.qty ?? 0;
    if (already + l.quantity > f.perCustomerLimit) {
      throw new UserError(`Flash sale limit: you can buy at most ${f.perCustomerLimit} of "${l.name}" (${already} already purchased).`);
    }
  }

  const order = await withTransaction(async (session) => {
    const orderNumber = await nextOrderNumber(session);
    const orderId = new mongoose.Types.ObjectId();

    for (const l of view.lines) {
      await adjustStock(
        { productId: l.productId, variantId: l.variantId, delta: -l.quantity, type: "sale", reference: orderNumber, order: String(orderId) },
        session,
      );
      if (l.flashSaleId) {
        const res = await FlashSale.updateOne(
          { _id: l.flashSaleId, items: { $elemMatch: { product: l.productId, remaining: { $gte: l.quantity } } } },
          { $inc: { "items.$.remaining": -l.quantity } },
          { session },
        );
        if (res.modifiedCount !== 1) throw new UserError(`Flash sale stock for "${l.name}" just sold out.`);
      }
    }

    let couponRef: { id?: mongoose.Types.ObjectId; code?: string } = {};
    if (t.couponApplied && view.couponCode) {
      const c = await Coupon.findOneAndUpdate(
        { code: view.couponCode.toUpperCase(), $or: [{ usageLimit: null }, { usageLimit: { $exists: false } }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
        { $inc: { usedCount: 1 } },
        { returnDocument: "after", session },
      ).lean();
      if (!c) throw new UserError("This coupon has just reached its usage limit.");
      couponRef = { id: c._id, code: c.code };
    } else if (view.couponCode && t.appliedPromotions.length) {
      couponRef = { code: view.couponCode.toUpperCase() };
    }

    const [created] = await Order.create(
      [
        {
          _id: orderId,
          orderNumber,
          user: customer?.id,
          customer: { name: input.name, phone: input.phone, email: email?.toLowerCase() },
          shippingAddress: {
            fullName: input.name,
            phone: input.phone,
            province: input.province,
            district: input.district,
            municipality: input.municipality,
            ward: input.ward,
            street: input.street,
            landmark: input.landmark,
          },
          notes: input.notes,
          items: view.lines.map((l) => ({
            product: l.productId,
            variantId: l.variantId,
            variantLabel: l.variantLabel,
            name: l.name,
            sku: l.sku,
            image: l.image,
            category: l.categoryId,
            brand: l.brandId,
            unitPrice: l.unitPrice,
            finalUnitPrice: l.finalUnitPrice,
            quantity: l.quantity,
            lineTotal: l.lineTotal,
            costPrice: l.costPrice,
            promotion: l.promotionId,
            flashSale: l.flashSaleId,
            discountLabel: l.label,
          })),
          subtotal: t.subtotal,
          productDiscount: t.productDiscount,
          cartDiscount: t.cartDiscount,
          couponDiscount: t.couponDiscount,
          coupon: couponRef,
          shippingFee: t.shippingFee,
          taxAmount: t.taxAmount,
          taxInclusive: t.taxInclusive,
          vatRate: t.taxAmount > 0 ? settings.tax?.vatRate ?? 13 : 0,
          total: t.total,
          appliedPromotions: t.appliedPromotions.map((p) => ({ promotion: p.id, name: p.name, amount: p.amount })),
          paymentMethod: input.paymentMethod,
          paymentStatus: "pending",
          status: "pending",
          timeline: [{ status: "pending", note: "Order placed", at: new Date() }],
          ip,
        },
      ],
      { session },
    );

    await Payment.create(
      [{ order: orderId, method: input.paymentMethod, amount: t.total, status: input.paymentMethod === "cod" || input.paymentMethod === "bank_transfer" ? "pending" : "initiated" }],
      { session },
    );

    const cart = await getCartDoc(false);
    if (cart) {
      await Cart.updateOne({ _id: cart._id }, { $set: { items: [], couponCode: null, convertedAt: new Date() } }, { session });
    }
    return created;
  });

  // Side effects after commit.
  await notifyStaff("orders", "new_order", `New order ${order.orderNumber}`, `${input.name} • ${formatNPR(order.total)}`, `/orders/${order._id}`);
  if (customer) await notifyCustomer(customer.id, "order_placed", `Order ${order.orderNumber} placed`, "We'll confirm it shortly.", `/account/orders/${order._id}`);
  if (email) {
    await sendEmail(email, `Order ${order.orderNumber} received – MantraSphere Mart`, [
      `Hi ${input.name},`,
      `Thank you for shopping with MantraSphere Mart. We have received your order ${order.orderNumber} totalling ${formatNPR(order.total)}.`,
      `Payment method: ${input.paymentMethod.replace("_", " ").toUpperCase()}.`,
    ], { label: "Track your order", url: appUrl(`/track-order?order=${order.orderNumber}`) });
  }
  if (settings.notifications?.emailOnNewOrder && settings.notifications.adminEmails?.length) {
    await sendEmail(settings.notifications.adminEmails, `New order ${order.orderNumber}`, [`${input.name} placed an order for ${formatNPR(order.total)}.`]);
  }
  await checkLowStock(view.lines.map((l) => l.productId));
  return { id: String(order._id), orderNumber: order.orderNumber, total: order.total, paymentMethod: order.paymentMethod };
}

export async function checkLowStock(productIds: string[]) {
  const products = await Product.find({ _id: { $in: productIds } }).select("name stock lowStockThreshold hasVariants variants").lean();
  const settings = await getSettings();
  const low: string[] = [];
  for (const p of products) {
    const stock = p.hasVariants ? p.variants.reduce((s, v) => s + v.stock, 0) : p.stock;
    if (stock <= (p.lowStockThreshold ?? 5)) {
      await notifyStaff("inventory", "low_stock", `Low stock: ${p.name}`, `${stock} unit(s) left`, `/inventory?filter=low`);
      low.push(`${p.name}: ${stock} left`);
    }
  }
  if (low.length && settings.notifications?.emailOnLowStock && settings.notifications.adminEmails?.length) {
    await sendEmail(settings.notifications.adminEmails, "Low stock alert", low);
  }
}

/* ---------------------------- Status transitions --------------------------- */

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "rejected", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  rejected: [],
  returned: [],
};

export function allowedTransitions(status: OrderStatus): OrderStatus[] {
  return TRANSITIONS[status] ?? [];
}

/** Restores stock, flash-sale quantity and coupon usage for a cancelled/rejected/returned order (idempotent). */
async function restoreOrderStock(orderId: string, type: "cancel" | "return", by?: string) {
  await withTransaction(async (session) => {
    const order = await Order.findOneAndUpdate({ _id: orderId, stockRestored: { $ne: true } }, { stockRestored: true }, { session, returnDocument: "after" });
    if (!order) return;
    for (const it of order.items) {
      await adjustStock(
        { productId: String(it.product), variantId: it.variantId ? String(it.variantId) : null, delta: it.quantity, type, reference: order.orderNumber, by, order: orderId },
        session,
      );
      if (it.flashSale) {
        await FlashSale.updateOne({ _id: it.flashSale, "items.product": it.product }, { $inc: { "items.$.remaining": it.quantity } }, { session });
      }
    }
    if (order.coupon?.id) await Coupon.updateOne({ _id: order.coupon.id, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
  });
}

export async function changeOrderStatus(
  orderId: string,
  next: OrderStatus,
  opts: { by?: string; note?: string; provider?: string; trackingNumber?: string; force?: boolean },
) {
  await connectDB();
  const order = await Order.findById(orderId);
  if (!order) throw new UserError("Order not found.");
  const current = order.status as OrderStatus;
  if (!opts.force && !allowedTransitions(current).includes(next)) {
    throw new UserError(`Cannot change an order from "${current}" to "${next}".`);
  }
  const before = { status: current };
  order.status = next;
  order.timeline.push({ status: next, note: opts.note, at: new Date(), by: opts.by ? new mongoose.Types.ObjectId(opts.by) : undefined });
  if (next === "shipped") {
    order.shipment = { ...(order.shipment ?? {}), provider: opts.provider, trackingNumber: opts.trackingNumber, shippedAt: new Date() };
  }
  if (next === "delivered") {
    order.shipment = { ...(order.shipment ?? {}), deliveredAt: new Date() };
    if (order.paymentMethod === "cod" && order.paymentStatus === "pending") {
      order.paymentStatus = "paid";
      await Payment.updateOne({ order: order._id, method: "cod" }, { status: "completed", verifiedAt: new Date(), verifiedBy: opts.by });
    }
  }
  await order.save();
  if (next === "cancelled" || next === "rejected") await restoreOrderStock(orderId, "cancel", opts.by);
  if (next === "returned") await restoreOrderStock(orderId, "return", opts.by);

  if (order.user) {
    await notifyCustomer(String(order.user), "order_status", `Order ${order.orderNumber} is ${next.replace(/_/g, " ")}`, opts.note, `/account/orders/${order._id}`);
  }
  if (order.customer?.email) {
    await sendEmail(order.customer.email, `Order ${order.orderNumber}: ${next.replace(/_/g, " ")}`, [
      `Hi ${order.customer.name},`,
      `Your order ${order.orderNumber} is now "${next.replace(/_/g, " ")}".`,
      ...(opts.trackingNumber ? [`Tracking number: ${opts.trackingNumber} (${opts.provider ?? "courier"})`] : []),
      ...(opts.note ? [opts.note] : []),
    ], { label: "Track order", url: appUrl(`/track-order?order=${order.orderNumber}`) });
  }
  return { before, after: { status: next } };
}

/** Marks a payment completed and the order paid (used by gateway verification and manual verification). */
export async function markPaymentCompleted(paymentId: string, data: { gatewayTransactionId?: string; response?: unknown; by?: string }) {
  await connectDB();
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: { $in: ["initiated", "pending", "failed"] } },
    { status: "completed", gatewayTransactionId: data.gatewayTransactionId, verificationResponse: data.response, verifiedAt: new Date(), verifiedBy: data.by },
    { returnDocument: "after" },
  );
  if (!payment) return null;
  const order = await Order.findByIdAndUpdate(payment.order, { paymentStatus: "paid", $push: { timeline: { status: "payment_received", note: `Payment verified (${payment.method})`, at: new Date() } } }, { returnDocument: "after" });
  if (order) {
    await notifyStaff("payments", "payment_received", `Payment received for ${order.orderNumber}`, formatNPR(payment.amount), `/orders/${order._id}`);
  }
  return payment;
}
