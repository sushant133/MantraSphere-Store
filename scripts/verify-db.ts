/** Sanity checks against a seeded TEST database (run after e2e): stock ledger consistency + oversell concurrency test.
 *   npx tsx --conditions=react-server scripts/verify-db.ts
 * Never run against production: it creates and deletes a temporary product. */
import { config } from "dotenv";
config({ path: ".env.local" });
import mongoose from "mongoose";
import { Product, InventoryMovement } from "@/models/catalog";
import { Order, Payment } from "@/models/order";
import { AuditLog } from "@/models/system";
import { Promotion } from "@/models/marketing";
import { withTransaction } from "@/lib/db";
import { adjustStock } from "@/services/stock";

async function main() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const rc = await Product.findOne({ slug: "panasonic-1-8l-electric-rice-cooker" }).lean();
  const orders = await Order.find({ "items.product": rc!._id }).lean();
  const sold = orders.reduce((s, o) => s + o.items.reduce((a, i) => a + i.quantity, 0), 0);
  console.log("Rice cooker: seeded 40, sold", sold, "→ stock", rc!.stock, "soldCount", rc!.soldCount, rc!.stock === 40 - sold ? "OK" : "MISMATCH");
  console.log("Sale ledger entries:", await InventoryMovement.countDocuments({ product: rc!._id, type: "sale" }));
  console.log("Orders:", orders.map((o) => `${o.orderNumber} ${o.status} ${o.paymentMethod} total=${o.total} ship=${o.shippingFee}`).join(" | "));
  console.log("Payments:", (await Payment.find({ order: { $in: orders.map((o) => o._id) } }).lean()).map((p) => `${p.method}:${p.status}`).join(", "));
  console.log("Audit actions:", (await AuditLog.distinct("action")).join(", "));
  const promo = await Promotion.findOne({ name: /Dashain Test Offer/ }).sort({ createdAt: -1 }).lean();
  console.log("Promotion:", promo?.approvalStatus, "published", promo?.isPublished);

  // Oversell test: 5 units, 20 concurrent buyers of 1 unit each.
  const p = await Product.create({ name: "Concurrency Test", slug: `conc-${Date.now()}`, sku: `CONC-${Date.now()}`, category: rc!.category, regularPrice: 10, sellingPrice: 10, stock: 5, status: "draft" });
  const results = await Promise.allSettled(
    Array.from({ length: 20 }, () => withTransaction((s) => adjustStock({ productId: String(p._id), delta: -1, type: "sale", reason: "concurrency test" }, s))),
  );
  const ok = results.filter((r) => r.status === "fulfilled").length;
  const after = await Product.findById(p._id).lean();
  console.log(`Oversell test: ${ok}/20 purchases succeeded, final stock ${after!.stock}`, ok === 5 && after!.stock === 0 ? "OK (no overselling)" : "FAIL");
  await Product.deleteOne({ _id: p._id });
  await InventoryMovement.deleteMany({ product: p._id });
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
