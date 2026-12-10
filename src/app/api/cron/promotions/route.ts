import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import { Promotion, FlashSale } from "@/models/marketing";
import { StockAlert, Product } from "@/models/catalog";
import { Cart } from "@/models/customer";
import { User } from "@/models/user";
import { PROMOTION_MODULE, type PromotionKind } from "@/lib/permissions";
import { notifyStaff } from "@/lib/notify";
import { sendEmail, appUrl } from "@/lib/email";

/**
 * Scheduled maintenance (Vercel Cron, see vercel.json). Public visibility of
 * promotions is computed from start/end dates at query time, so campaigns go
 * live and expire on schedule even if this job never runs; the job only sends
 * notifications and housekeeping emails.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || auth.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(expected))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const now = new Date();
  const summary = { started: 0, ended: 0, stockAlerts: 0, abandoned: 0 };

  // Campaign start / expiry notifications.
  for (const Model of [Promotion, FlashSale] as const) {
    const label = Model === Promotion ? "Promotion" : "Flash sale";
    const moduleOf = (p: { kind: PromotionKind }) => (Model === Promotion ? PROMOTION_MODULE[p.kind] : "flash_sales");
    const path = Model === Promotion ? "promotions" : "flash-sales";
    const started = await (Model as typeof Promotion).find({ approvalStatus: "approved", isPublished: true, startsAt: { $lte: now }, endsAt: { $gt: now }, startNotifiedAt: null }).limit(50);
    for (const p of started) {
      await notifyStaff(moduleOf(p), "campaign_started", `${label} is now live: ${p.name}`, undefined, `/${path}/${p._id}`);
      await (Model as typeof Promotion).updateOne({ _id: p._id }, { startNotifiedAt: now });
      summary.started++;
    }
    const ended = await (Model as typeof Promotion).find({ approvalStatus: "approved", endsAt: { $lte: now }, endNotifiedAt: null }).limit(50);
    for (const p of ended) {
      await notifyStaff(moduleOf(p), "campaign_expired", `${label} expired: ${p.name}`, undefined, `/${path}/${p._id}`);
      await (Model as typeof Promotion).updateOne({ _id: p._id }, { endNotifiedAt: now });
      summary.ended++;
    }
  }

  // Back-in-stock alerts.
  const alerts = await StockAlert.find({ notifiedAt: null }).limit(200).lean();
  const productIds = [...new Set(alerts.map((a) => String(a.product)))];
  const products = await Product.find({ _id: { $in: productIds }, status: "published", isActive: true }).select("name slug stock hasVariants variants").lean();
  for (const p of products) {
    const stock = p.hasVariants ? p.variants.reduce((s, v) => s + v.stock, 0) : p.stock;
    if (stock <= 0) continue;
    for (const a of alerts.filter((x) => String(x.product) === String(p._id))) {
      const r = await sendEmail(a.email, `${p.name} is back in stock`, [`Good news! "${p.name}" is available again at MantraSphere Mart.`], { label: "Shop now", url: appUrl(`/products/${p.slug}`) });
      if (r.sent) {
        await StockAlert.updateOne({ _id: a._id }, { notifiedAt: now });
        summary.stockAlerts++;
      }
    }
  }

  // Abandoned cart reminders — only for customers who opted in to marketing emails.
  const cutoff = new Date(now.getTime() - 24 * 3600_000);
  const carts = await Cart.find({ user: { $ne: null }, "items.0": { $exists: true }, updatedAt: { $lt: cutoff }, reminderSentAt: null }).limit(50).lean();
  for (const c of carts) {
    const u = await User.findById(c.user).select("name email marketingConsent status").lean();
    if (!u || !u.marketingConsent || u.status !== "active") continue;
    const r = await sendEmail(u.email, "You left something in your cart", [`Hi ${u.name}, the items in your MantraSphere cart are waiting for you.`], { label: "View cart", url: appUrl("/cart") });
    if (r.sent) {
      await Cart.updateOne({ _id: c._id }, { reminderSentAt: now });
      summary.abandoned++;
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}
