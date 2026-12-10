"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Product, Review, StockAlert } from "@/models/catalog";
import { Wishlist, Address, Cart } from "@/models/customer";
import { Newsletter } from "@/models/marketing";
import { Order, Payment, ReturnRequest } from "@/models/order";
import { User } from "@/models/user";
import { getCustomer, hashPassword, verifyPassword, requestMeta, revokeAllSessions, createSession } from "@/lib/auth/session";
import { requireCustomer } from "@/lib/auth/guards";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { rateLimit } from "@/lib/rate-limit";
import { checkoutSchema, addressBookSchema, changePasswordSchema, nepalPhone, reqStr, optStr } from "@/lib/validations";
import { getCartDoc, buildCartView } from "@/services/cart";
import { placeOrder, orderAccessToken, verifyOrderAccessToken } from "@/services/orders";
import { notifyStaff } from "@/lib/notify";
import { appUrl } from "@/lib/email";
import { esewa, khalti, fonepay } from "@/lib/payments/gateways";
import { isProtectedDemoEmail } from "@/lib/demo";

/* ---------------------------------- Cart ---------------------------------- */

export async function addToCartAction(productId: string, variantId: string | null, quantity: number): Promise<ActionResult<{ count: number }>> {
  return runAction(async () => {
    assertObjectId(productId, "product");
    if (variantId) assertObjectId(variantId, "variant");
    const qty = Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)));
    await rateLimit("cart", 120, 60);
    await connectDB();
    const p = await Product.findOne({ _id: productId, status: "published", isActive: true }).lean();
    if (!p) throw new UserError("This product is not available.");
    let available = p.stock;
    if (p.hasVariants) {
      if (!variantId) throw new UserError("Please choose an option (colour/size) first.");
      const v = p.variants.find((x) => String(x._id) === variantId && x.isActive !== false);
      if (!v) throw new UserError("Selected option is not available.");
      available = v.stock;
    }
    const cart = (await getCartDoc(true))!;
    const existing = cart.items.find((i) => String(i.product) === productId && String(i.variantId ?? "") === (p.hasVariants ? variantId : ""));
    const newQty = (existing?.quantity ?? 0) + qty;
    if (available <= 0) throw new UserError("Sorry, this item is out of stock.");
    if (newQty > available) throw new UserError(`Only ${available} unit(s) available${existing ? ` (you already have ${existing.quantity} in your cart)` : ""}.`);
    if (existing) existing.quantity = newQty;
    else cart.items.push({ product: new mongoose.Types.ObjectId(productId), variantId: p.hasVariants && variantId ? new mongoose.Types.ObjectId(variantId) : undefined, quantity: qty });
    await cart.save();
    revalidatePath("/", "layout");
    return { ok: true, message: "Added to cart", data: { count: cart.items.reduce((s, i) => s + i.quantity, 0) } };
  });
}

export async function updateCartItemAction(productId: string, variantId: string | null, quantity: number): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(productId, "product");
    const cart = await getCartDoc(false);
    if (!cart) return { ok: true };
    const qty = Math.floor(Number(quantity));
    const idx = cart.items.findIndex((i) => String(i.product) === productId && String(i.variantId ?? "") === (variantId ?? ""));
    if (idx < 0) return { ok: true };
    if (qty <= 0) cart.items.splice(idx, 1);
    else {
      const p = await Product.findById(productId).lean();
      const available = p?.hasVariants ? (p.variants.find((v) => String(v._id) === variantId)?.stock ?? 0) : (p?.stock ?? 0);
      if (qty > available) throw new UserError(`Only ${available} unit(s) available.`);
      cart.items[idx].quantity = Math.min(qty, 99);
    }
    await cart.save();
    revalidatePath("/", "layout");
    return { ok: true };
  });
}

export async function applyCouponAction(code: string): Promise<ActionResult> {
  return runAction(async () => {
    const c = String(code ?? "").trim().toUpperCase().slice(0, 40);
    await rateLimit("coupon", 20, 600);
    const cart = await getCartDoc(false);
    if (!cart || !cart.items.length) throw new UserError("Your cart is empty.");
    if (!c) {
      cart.couponCode = undefined;
      await cart.save();
      revalidatePath("/cart");
      return { ok: true, message: "Coupon removed" };
    }
    const customer = await getCustomer();
    const view = await buildCartView({ couponCode: c, who: { userId: customer?.id, email: customer?.email } });
    if (view.couponError) throw new UserError(view.couponError);
    cart.couponCode = c;
    await cart.save();
    revalidatePath("/cart");
    return { ok: true, message: `Code ${c} applied` };
  });
}

/* -------------------------------- Checkout -------------------------------- */

export type CheckoutQuote = Awaited<ReturnType<typeof buildCartView>>;

/** Recalculates totals live as the customer edits their address / coupon. */
export async function quoteCheckoutAction(input: { province?: string; district?: string; couponCode?: string; email?: string; phone?: string }) {
  const customer = await getCustomer();
  return buildCartView({
    couponCode: input.couponCode?.trim() || null,
    province: input.province,
    district: input.district,
    who: { userId: customer?.id, email: input.email || customer?.email, phone: input.phone },
    persistAdjustments: false,
  });
}

export async function placeOrderAction(values: unknown): Promise<ActionResult<{ orderId: string; orderNumber: string; token: string; next: "success" | "pay" }>> {
  return runAction(async () => {
    const data = checkoutSchema.parse(values);
    await rateLimit("checkout", 10, 600);
    const customer = await getCustomer();
    const { ip } = await requestMeta();
    const order = await placeOrder({ ...data, ward: Number(data.ward) }, customer ? { id: customer.id, email: customer.email } : null, ip);
    revalidatePath("/", "layout");
    const token = orderAccessToken(order.id);
    const online = ["esewa", "khalti", "fonepay"].includes(order.paymentMethod);
    return {
      ok: true,
      message: "Order placed successfully",
      data: { orderId: order.id, orderNumber: order.orderNumber, token, next: online ? "pay" : "success" },
    };
  });
}

type PaymentStart = { kind: "form"; url: string; fields: Record<string, string> } | { kind: "redirect"; url: string };

/** Starts an online payment for an order. Returns either a form to POST or a URL to redirect to. */
export async function initiatePaymentAction(orderId: string, token: string): Promise<ActionResult<PaymentStart>> {
  return runAction<PaymentStart>(async () => {
    assertObjectId(orderId, "order");
    await connectDB();
    const customer = await getCustomer();
    const order = await Order.findById(orderId).lean();
    if (!order) throw new UserError("Order not found.");
    const owns = customer && order.user && String(order.user) === customer.id;
    if (!owns && !verifyOrderAccessToken(orderId, token)) throw new UserError("You cannot pay for this order.");
    if (order.paymentStatus === "paid") throw new UserError("This order is already paid.");
    if (["cancelled", "rejected"].includes(order.status)) throw new UserError("This order was cancelled.");

    const payment = await Payment.findOne({ order: order._id, method: order.paymentMethod }).sort({ createdAt: -1 });
    if (!payment) throw new UserError("Payment record missing.");
    const amount = order.total;
    const accessToken = orderAccessToken(orderId);

    if (order.paymentMethod === "esewa") {
      if (!process.env.ESEWA_PRODUCT_CODE || !process.env.ESEWA_SECRET_KEY) throw new UserError("eSewa is not configured.");
      const uuid = `${order.orderNumber}-${Date.now()}`;
      payment.gatewayRef = uuid;
      payment.status = "initiated";
      await payment.save();
      const form = esewa.buildForm({
        amount,
        transactionUuid: uuid,
        successUrl: appUrl(`/api/payments/esewa/callback?pid=${payment._id}`),
        failureUrl: appUrl(`/api/payments/esewa/callback?pid=${payment._id}&failed=1`),
      });
      return { ok: true, data: { kind: "form", url: form.url, fields: form.fields } };
    }
    if (order.paymentMethod === "khalti") {
      if (!process.env.KHALTI_SECRET_KEY) throw new UserError("Khalti is not configured.");
      const res = await khalti.initiate({
        amount,
        orderId: String(order._id),
        orderName: `Order ${order.orderNumber}`,
        returnUrl: appUrl(`/api/payments/khalti/callback?pid=${payment._id}`),
        websiteUrl: appUrl("/"),
        customer: { name: order.customer?.name ?? "Customer", email: order.customer?.email ?? undefined, phone: order.customer?.phone ?? "" },
      });
      payment.gatewayRef = res.pidx;
      payment.status = "initiated";
      await payment.save();
      return { ok: true, data: { kind: "redirect", url: res.paymentUrl } };
    }
    if (order.paymentMethod === "fonepay") {
      if (!process.env.FONEPAY_MERCHANT_CODE || !process.env.FONEPAY_SECRET_KEY) throw new UserError("Fonepay is not configured.");
      const prn = `${order.orderNumber}${Date.now().toString().slice(-6)}`;
      payment.gatewayRef = prn;
      payment.status = "initiated";
      await payment.save();
      const url = fonepay.buildRedirect({
        prn,
        amount,
        returnUrl: appUrl(`/api/payments/fonepay/callback?pid=${payment._id}`),
        remarks1: `Order ${order.orderNumber}`,
        remarks2: "MantraSphere Mart",
      });
      return { ok: true, data: { kind: "redirect", url } };
    }
    void accessToken;
    throw new UserError("This order does not use an online payment method.");
  });
}

export async function submitBankReferenceAction(orderId: string, token: string, reference: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(orderId, "order");
    const ref = String(reference ?? "").trim().slice(0, 80);
    if (ref.length < 4) throw new UserError("Enter the bank transaction reference number.");
    await connectDB();
    const customer = await getCustomer();
    const order = await Order.findById(orderId).lean();
    if (!order || order.paymentMethod !== "bank_transfer") throw new UserError("Order not found.");
    const owns = customer && order.user && String(order.user) === customer.id;
    if (!owns && !verifyOrderAccessToken(orderId, token)) throw new UserError("Not allowed.");
    await Payment.updateOne({ order: order._id, method: "bank_transfer" }, { bankReference: ref, status: "pending" });
    await notifyStaff("payments", "payment_verification", `Bank transfer to verify: ${order.orderNumber}`, `Reference ${ref}`, `/payments?status=pending`);
    return { ok: true, message: "Reference submitted. We'll verify your payment shortly." };
  });
}

/* --------------------------------- Account -------------------------------- */

export async function updateProfileAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireCustomer();
    const data = z.object({ name: reqStr("Full name", 100), phone: nepalPhone, marketingConsent: z.preprocess((v) => v === "on", z.boolean()) }).parse(formToObject(fd));
    await connectDB();
    await User.updateOne({ _id: me.id }, data);
    revalidatePath("/account");
    return { ok: true, message: "Profile updated" };
  });
}

export async function changePasswordAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireCustomer();
    if (isProtectedDemoEmail(me.email)) throw new UserError("The demo account password cannot be changed.");
    const data = changePasswordSchema.parse(formToObject(fd));
    await rateLimit("change-pw", 5, 900, me.id);
    await connectDB();
    const user = await User.findById(me.id).select("+passwordHash");
    if (!user || !(await verifyPassword(data.currentPassword, user.passwordHash))) throw new UserError("Current password is incorrect.");
    user.passwordHash = await hashPassword(data.password);
    user.passwordChangedAt = new Date();
    await user.save();
    await revokeAllSessions(me.id);
    await createSession(me.id, "customer");
    return { ok: true, message: "Password changed. Other devices have been signed out." };
  });
}

export async function saveAddressAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireCustomer();
    const raw = formToObject(fd);
    const data = addressBookSchema.parse(raw);
    await connectDB();
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    if (data.isDefault) await Address.updateMany({ user: me.id }, { isDefault: false });
    const doc = {
      label: data.label || "Home",
      isDefault: !!data.isDefault,
      address: { fullName: data.fullName, phone: data.phone, province: data.province, district: data.district, municipality: data.municipality, ward: data.ward, street: data.street, landmark: data.landmark },
    };
    if (id) {
      const res = await Address.updateOne({ _id: id, user: me.id }, doc);
      if (!res.matchedCount) throw new UserError("Address not found.");
    } else {
      const count = await Address.countDocuments({ user: me.id });
      if (count >= 10) throw new UserError("You can save up to 10 addresses.");
      await Address.create({ ...doc, user: me.id, isDefault: doc.isDefault || count === 0 });
    }
    revalidatePath("/account/addresses");
    return { ok: true, message: "Address saved", redirect: "/account/addresses" };
  });
}

export async function deleteAddressAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireCustomer();
    assertObjectId(id);
    await connectDB();
    await Address.deleteOne({ _id: id, user: me.id });
    revalidatePath("/account/addresses");
    return { ok: true, message: "Address removed" };
  });
}

export async function toggleWishlistAction(productId: string): Promise<ActionResult<{ inWishlist: boolean }>> {
  return runAction(async () => {
    const me = await getCustomer();
    if (!me) throw new UserError("Please log in to save items to your wishlist.");
    assertObjectId(productId, "product");
    await connectDB();
    const wl = (await Wishlist.findOne({ user: me.id })) ?? new Wishlist({ user: me.id, products: [] });
    const has = wl.products.some((p) => String(p) === productId);
    if (has) wl.products = wl.products.filter((p) => String(p) !== productId) as typeof wl.products;
    else {
      if (wl.products.length >= 200) throw new UserError("Your wishlist is full.");
      wl.products.push(new mongoose.Types.ObjectId(productId));
    }
    await wl.save();
    revalidatePath("/account/wishlist");
    return { ok: true, message: has ? "Removed from wishlist" : "Saved to wishlist", data: { inWishlist: !has } };
  });
}

export async function trackViewAction(productId: string): Promise<void> {
  if (!mongoose.isValidObjectId(productId)) return;
  await connectDB();
  await Product.updateOne({ _id: productId }, { $inc: { viewCount: 1 } });
  const me = await getCustomer();
  if (!me) return;
  await User.updateOne({ _id: me.id }, { $pull: { recentlyViewed: { product: productId } } });
  await User.updateOne({ _id: me.id }, { $push: { recentlyViewed: { $each: [{ product: productId, at: new Date() }], $position: 0, $slice: 20 } } });
}

export async function submitReviewAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireCustomer();
    const data = z
      .object({ productId: z.string(), rating: z.coerce.number().int().min(1).max(5), title: optStr(120), comment: reqStr("Review", 2000) })
      .parse(formToObject(fd));
    assertObjectId(data.productId, "product");
    await rateLimit("review", 5, 3600, me.id);
    await connectDB();
    const purchased = await Order.exists({ user: me.id, status: "delivered", "items.product": data.productId });
    await Review.findOneAndUpdate(
      { product: data.productId, user: me.id },
      { rating: data.rating, title: data.title, comment: data.comment, status: "pending", verifiedPurchase: !!purchased },
      { upsert: true },
    );
    await notifyStaff("reviews", "new_review", "New review awaiting approval", `${data.rating}★ — ${data.title ?? ""}`, "/reviews");
    return { ok: true, message: "Thanks! Your review will appear once approved." };
  });
}

export async function requestStockAlertAction(productId: string, email: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(productId, "product");
    const e = z.string().trim().toLowerCase().email("Enter a valid email").parse(email);
    await rateLimit("stock-alert", 10, 3600);
    await connectDB();
    const me = await getCustomer();
    await StockAlert.updateOne({ product: productId, email: e }, { $setOnInsert: { user: me?.id }, $unset: { notifiedAt: 1 } }, { upsert: true });
    return { ok: true, message: "We'll email you when it's back in stock." };
  });
}

export async function subscribeNewsletterAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const email = z.string().trim().toLowerCase().email("Enter a valid email").parse(fd.get("email"));
    await rateLimit("newsletter", 5, 3600);
    await connectDB();
    await Newsletter.updateOne({ email }, { $set: { consent: true } }, { upsert: true });
    return { ok: true, message: "Subscribed! Watch your inbox for offers." };
  });
}

export async function requestReturnAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireCustomer();
    const raw = formToObject(fd);
    const data = z
      .object({
        orderId: z.string(),
        type: z.enum(["return", "cancellation"]),
        reason: reqStr("Reason", 1000),
        images: z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.string().url()).max(5)),
      })
      .parse({ ...raw, images: (raw.images as unknown) ?? [] });
    assertObjectId(data.orderId, "order");
    await connectDB();
    const order = await Order.findOne({ _id: data.orderId, user: me.id }).lean();
    if (!order) throw new UserError("Order not found.");
    if (data.type === "cancellation" && !["pending", "confirmed", "processing"].includes(order.status))
      throw new UserError("This order can no longer be cancelled.");
    if (data.type === "return") {
      if (order.status !== "delivered") throw new UserError("Only delivered orders can be returned.");
      const deliveredAt = order.shipment?.deliveredAt ?? order.updatedAt;
      if (Date.now() - new Date(deliveredAt).getTime() > 7 * 86400_000) throw new UserError("The 7-day return window for this order has closed.");
    }
    const open = await ReturnRequest.exists({ order: order._id, status: "pending" });
    if (open) throw new UserError("You already have a pending request for this order.");
    await ReturnRequest.create({ order: order._id, user: me.id, type: data.type, reason: data.reason, images: data.images });
    await notifyStaff("returns", data.type === "return" ? "return_request" : "cancellation_request", `${data.type === "return" ? "Return" : "Cancellation"} request: ${order.orderNumber}`, data.reason.slice(0, 120), "/returns");
    revalidatePath(`/account/orders/${order._id}`);
    return { ok: true, message: "Request submitted. We'll get back to you shortly." };
  });
}

export async function clearCartAction(): Promise<ActionResult> {
  return runAction(async () => {
    const cart = await getCartDoc(false);
    if (cart) await Cart.updateOne({ _id: cart._id }, { items: [], couponCode: null });
    revalidatePath("/", "layout");
    return { ok: true, message: "Cart cleared" };
  });
}
