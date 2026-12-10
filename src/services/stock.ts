import "server-only";
import mongoose, { type ClientSession } from "mongoose";
import { Product, InventoryMovement } from "@/models/catalog";
import { UserError } from "@/lib/errors";

/* ------------------------------- Stock helpers ----------------------------- */

export async function adjustStock(
  args: {
    productId: string;
    variantId?: string | null;
    delta: number; // negative = remove
    type: "in" | "out" | "adjustment" | "sale" | "return" | "cancel" | "purchase";
    reason?: string;
    reference?: string;
    by?: string;
    order?: string;
    supplier?: string;
    purchase?: string;
  },
  session?: ClientSession,
) {
  const { productId, variantId, delta } = args;
  const pid = new mongoose.Types.ObjectId(productId);
  let before = 0;
  let after = 0;
  if (variantId) {
    const vid = new mongoose.Types.ObjectId(variantId);
    const filter: Record<string, unknown> = { _id: pid, variants: { $elemMatch: { _id: vid, ...(delta < 0 ? { stock: { $gte: -delta } } : {}) } } };
    const res = await Product.findOneAndUpdate(
      filter,
      { $inc: { "variants.$.stock": delta, ...(args.type === "sale" ? { soldCount: -delta } : {}), ...(args.type === "cancel" || args.type === "return" ? { soldCount: -delta } : {}) } },
      { returnDocument: "after", session },
    ).lean();
    if (!res) throw new UserError("Insufficient stock for the selected option.");
    after = res.variants.find((v) => String(v._id) === variantId)?.stock ?? 0;
    before = after - delta;
  } else {
    const filter: Record<string, unknown> = { _id: pid, ...(delta < 0 ? { stock: { $gte: -delta } } : {}) };
    const res = await Product.findOneAndUpdate(
      filter,
      { $inc: { stock: delta, ...(args.type === "sale" ? { soldCount: -delta } : {}), ...(args.type === "cancel" || args.type === "return" ? { soldCount: -delta } : {}) } },
      { returnDocument: "after", session },
    ).lean();
    if (!res) throw new UserError("Insufficient stock.");
    after = res.stock;
    before = after - delta;
  }
  await InventoryMovement.create(
    [
      {
        product: pid,
        variantId: variantId || undefined,
        type: args.type,
        quantity: delta,
        before,
        after,
        reason: args.reason,
        reference: args.reference,
        by: args.by,
        order: args.order,
        supplier: args.supplier,
        purchase: args.purchase,
      },
    ],
    { session },
  );
  return { before, after };
}
