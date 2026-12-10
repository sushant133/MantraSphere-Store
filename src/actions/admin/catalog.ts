"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDB, withTransaction } from "@/lib/db";
import { Product, Category, Brand, Supplier, Purchase, Review } from "@/models/catalog";
import { requirePermission } from "@/lib/auth/guards";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { productSchema, categorySchema, brandSchema, reqStr, optStr } from "@/lib/validations";
import { slugify } from "@/lib/format";
import { audit } from "@/lib/audit";
import { categoryPathFor } from "@/services/catalog";
import { adjustStock } from "@/services/orders";

type Sluggable = { exists(filter: Record<string, unknown>): PromiseLike<unknown> };
async function uniqueSlug(model: Sluggable, base: string, excludeId?: string) {
  let slug = slugify(base) || "item";
  let i = 1;
  while (await model.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) slug = `${slugify(base)}-${++i}`;
  return slug;
}

/* -------------------------------- Products -------------------------------- */

export async function saveProductAction(id: string | null, values: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    if (id) assertObjectId(id);
    const actor = await requirePermission("products", id ? "edit" : "create");
    const data = productSchema.parse(values);
    // Publishing is its own permission.
    await connectDB();
    const existing = id ? await Product.findById(id).lean() : null;
    if (id && !existing) throw new UserError("Product not found.");
    const wasPublished = existing?.status === "published";
    if (data.status === "published" && !wasPublished) await requirePermission("products", "publish");
    if (data.status === "draft" && wasPublished) await requirePermission("products", "unpublish");
    if (!(await Category.exists({ _id: data.category }))) throw new UserError("Choose a valid category.");
    if (data.hasVariants && !data.variants.length) throw new UserError("Add at least one variant or turn variants off.");

    const slug = await uniqueSlug(Product , data.slug || data.name, id ?? undefined);
    const categoryPath = await categoryPathFor(data.category);
    const doc = {
      name: data.name,
      slug,
      sku: data.sku.toUpperCase(),
      shortDescription: data.shortDescription,
      description: data.description,
      category: data.category,
      categoryPath,
      brand: data.brand ?? null,
      regularPrice: data.regularPrice,
      sellingPrice: data.sellingPrice,
      discountPrice: data.discountPrice ?? null,
      costPrice: data.costPrice ?? null,
      lowStockThreshold: data.lowStockThreshold,
      images: data.images,
      specifications: data.specifications,
      hasVariants: data.hasVariants,
      variants: data.hasVariants ? data.variants.map((v) => ({ ...v, _id: v._id && mongoose.isValidObjectId(v._id) ? v._id : new mongoose.Types.ObjectId() })) : [],
      tags: data.tags,
      warranty: data.warranty,
      deliveryInfo: data.deliveryInfo,
      isFeatured: data.isFeatured,
      isNewArrival: data.isNewArrival,
      isBestSeller: data.isBestSeller,
      isTrending: data.isTrending,
      isActive: data.isActive,
      status: data.status,
      seo: { title: data.seoTitle, description: data.seoDescription },
    };

    if (id) {
      // Stock changes go through the inventory ledger so history stays accurate.
      await Product.updateOne({ _id: id }, doc);
      if (!data.hasVariants && data.stock !== existing!.stock) {
        await adjustStock({ productId: id, delta: data.stock - existing!.stock, type: "adjustment", reason: "Edited on product form", by: actor.id });
      }
      await audit(actor, {
        action: "update",
        module: "products",
        recordId: id,
        summary: `Updated ${data.name}`,
        before: { sellingPrice: existing!.sellingPrice, regularPrice: existing!.regularPrice, status: existing!.status, stock: existing!.stock },
        after: { sellingPrice: data.sellingPrice, regularPrice: data.regularPrice, status: data.status, stock: data.stock },
      });
      revalidatePath("/", "layout");
      return { ok: true, message: "Product saved", data: { id } };
    }
    const created = await Product.create({ ...doc, stock: data.hasVariants ? 0 : data.stock, createdBy: actor.id });
    if (!data.hasVariants && data.stock > 0) {
      await Product.updateOne({ _id: created._id }, { stock: 0 });
      await adjustStock({ productId: String(created._id), delta: data.stock, type: "in", reason: "Opening stock", by: actor.id });
    }
    await audit(actor, { action: "create", module: "products", recordId: String(created._id), summary: `Created ${data.name}`, after: { sku: data.sku, price: data.sellingPrice } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Product created", data: { id: String(created._id) } };
  });
}

export async function setProductStatusAction(id: string, status: "draft" | "published"): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("products", status === "published" ? "publish" : "unpublish");
    await connectDB();
    const p = await Product.findByIdAndUpdate(id, { status }, { returnDocument: "before" }).lean();
    if (!p) throw new UserError("Product not found.");
    await audit(actor, { action: status === "published" ? "publish" : "unpublish", module: "products", recordId: id, summary: p.name, before: { status: p.status }, after: { status } });
    revalidatePath("/", "layout");
    return { ok: true, message: status === "published" ? "Product published" : "Product unpublished" };
  });
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("products", "delete");
    await connectDB();
    const p = await Product.findById(id).lean();
    if (!p) throw new UserError("Product not found.");
    const { Order } = await import("@/models/order");
    if (await Order.exists({ "items.product": id })) {
      // Keep order history intact: archive instead of hard delete.
      await Product.updateOne({ _id: id }, { status: "draft", isActive: false });
      await audit(actor, { action: "archive", module: "products", recordId: id, summary: `Archived ${p.name} (has orders)` });
      revalidatePath("/", "layout");
      return { ok: true, message: "Product has orders, so it was archived (hidden) instead of deleted." };
    }
    await Product.deleteOne({ _id: id });
    await Review.deleteMany({ product: id });
    await audit(actor, { action: "delete", module: "products", recordId: id, summary: `Deleted ${p.name}`, before: { sku: p.sku, name: p.name } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Product deleted", redirect: "../products" };
  });
}

/* ------------------------------- Categories ------------------------------- */

export async function saveCategoryAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("categories", id ? "edit" : "create");
    const data = categorySchema.parse(raw);
    await connectDB();
    if (data.parent) {
      if (id && data.parent === id) throw new UserError("A category cannot be its own parent.");
      if (id) {
        const path = await categoryPathFor(data.parent);
        if (path.some((p) => String(p) === id)) throw new UserError("A category cannot be moved under its own subcategory.");
      }
    }
    const slug = await uniqueSlug(Category , data.slug || data.name, id ?? undefined);
    const doc = { ...data, slug, parent: data.parent ?? null };
    if (id) {
      const before = await Category.findByIdAndUpdate(id, doc).lean();
      // Parent changed → recompute categoryPath for products in this subtree.
      if (before && String(before.parent ?? "") !== String(data.parent ?? "")) await rebuildCategoryPaths();
      await audit(actor, { action: "update", module: "categories", recordId: id, summary: data.name });
    } else {
      const c = await Category.create(doc);
      await audit(actor, { action: "create", module: "categories", recordId: String(c._id), summary: data.name });
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Category saved", redirect: "?" };
  });
}

async function rebuildCategoryPaths() {
  const cats = await Category.find().select("parent").lean();
  for (const c of cats) {
    const path = await categoryPathFor(String(c._id));
    await Product.updateMany({ category: c._id }, { categoryPath: path });
  }
}

export async function moveCategoryAction(id: string, dir: "up" | "down"): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("categories", "edit");
    await connectDB();
    const c = await Category.findById(id);
    if (!c) throw new UserError("Category not found.");
    const siblings = await Category.find({ parent: c.parent ?? null }).sort({ order: 1, name: 1 });
    siblings.forEach((s, i) => (s.order = i));
    const idx = siblings.findIndex((s) => String(s._id) === id);
    const swap = dir === "up" ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= siblings.length) return { ok: true };
    [siblings[idx].order, siblings[swap].order] = [siblings[swap].order, siblings[idx].order];
    await Promise.all(siblings.map((s) => s.save()));
    await audit(actor, { action: "reorder", module: "categories", recordId: id, summary: `${c.name} moved ${dir}` });
    revalidatePath("/", "layout");
    return { ok: true };
  });
}

export async function toggleCategoryPublishAction(id: string, publish: boolean): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("categories", publish ? "publish" : "unpublish");
    await connectDB();
    await Category.updateOne({ _id: id }, { isPublished: publish });
    await audit(actor, { action: publish ? "publish" : "unpublish", module: "categories", recordId: id });
    revalidatePath("/", "layout");
    return { ok: true, message: publish ? "Published" : "Unpublished" };
  });
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("categories", "delete");
    await connectDB();
    if (await Category.exists({ parent: id })) throw new UserError("Delete or move its subcategories first.");
    const n = await Product.countDocuments({ category: id });
    if (n) throw new UserError(`${n} product(s) use this category. Reassign them first.`);
    const c = await Category.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "categories", recordId: id, summary: c?.name });
    revalidatePath("/", "layout");
    return { ok: true, message: "Category deleted" };
  });
}

/* --------------------------------- Brands --------------------------------- */

export async function saveBrandAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("brands", id ? "edit" : "create");
    const data = brandSchema.parse(raw);
    await connectDB();
    const slug = await uniqueSlug(Brand , data.slug || data.name, id ?? undefined);
    if (id) await Brand.updateOne({ _id: id }, { ...data, slug });
    else await Brand.create({ ...data, slug });
    await audit(actor, { action: id ? "update" : "create", module: "brands", recordId: id ?? undefined, summary: data.name });
    revalidatePath("/", "layout");
    return { ok: true, message: "Brand saved", redirect: "?" };
  });
}

export async function deleteBrandAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("brands", "delete");
    await connectDB();
    const n = await Product.countDocuments({ brand: id });
    if (n) throw new UserError(`${n} product(s) use this brand. Reassign them first.`);
    const b = await Brand.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "brands", recordId: id, summary: b?.name });
    revalidatePath("/", "layout");
    return { ok: true, message: "Brand deleted" };
  });
}

/* -------------------------------- Inventory -------------------------------- */

export async function stockMovementAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = z
      .object({
        productId: z.string(),
        variantId: optStr(30),
        type: z.enum(["in", "out", "adjustment"]),
        quantity: z.coerce.number().int(),
        reason: reqStr("Reason", 300),
        reference: optStr(100),
      })
      .parse(formToObject(fd));
    const actor = await requirePermission("inventory", data.type === "in" ? "create" : "edit");
    assertObjectId(data.productId, "product");
    if (data.variantId) assertObjectId(data.variantId, "variant");
    await connectDB();
    let delta = data.quantity;
    if (data.type === "in") delta = Math.abs(delta);
    if (data.type === "out") delta = -Math.abs(delta);
    if (data.type === "adjustment") {
      // Adjustment sets the absolute counted quantity.
      const p = await Product.findById(data.productId).lean();
      if (!p) throw new UserError("Product not found.");
      const current = data.variantId ? (p.variants.find((v) => String(v._id) === data.variantId)?.stock ?? 0) : p.stock;
      if (data.quantity < 0) throw new UserError("Counted quantity cannot be negative.");
      delta = data.quantity - current;
    }
    if (delta === 0) return { ok: true, message: "No change." };
    const res = await adjustStock({ productId: data.productId, variantId: data.variantId || null, delta, type: data.type, reason: data.reason, reference: data.reference, by: actor.id });
    await audit(actor, { action: `stock_${data.type}`, module: "inventory", recordId: data.productId, summary: `${data.reason} (${delta > 0 ? "+" : ""}${delta})`, before: { stock: res.before }, after: { stock: res.after } });
    revalidatePath("/", "layout");
    return { ok: true, message: `Stock updated: ${res.before} → ${res.after}` };
  });
}

/* ------------------------- Suppliers & purchases --------------------------- */

export async function saveSupplierAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("suppliers", id ? "edit" : "create");
    const data = z
      .object({ name: reqStr("Name", 120), contactPerson: optStr(100), phone: optStr(30), email: optStr(120), address: optStr(300), panNumber: optStr(30), notes: optStr(1000) })
      .parse(raw);
    await connectDB();
    if (id) await Supplier.updateOne({ _id: id }, data);
    else await Supplier.create(data);
    await audit(actor, { action: id ? "update" : "create", module: "suppliers", recordId: id ?? undefined, summary: data.name });
    return { ok: true, message: "Supplier saved", redirect: "?" };
  });
}

export async function deleteSupplierAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("suppliers", "delete");
    await connectDB();
    if (await Purchase.exists({ supplier: id })) throw new UserError("Supplier has purchase records; it cannot be deleted.");
    await Supplier.deleteOne({ _id: id });
    await audit(actor, { action: "delete", module: "suppliers", recordId: id });
    return { ok: true, message: "Supplier deleted" };
  });
}

export async function recordPurchaseAction(values: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("suppliers", "create");
    await requirePermission("inventory", "create");
    const data = z
      .object({
        supplier: z.string(),
        reference: optStr(100),
        notes: optStr(1000),
        items: z.array(z.object({ product: z.string(), variantId: z.string().optional().nullable(), quantity: z.number().int().min(1), unitCost: z.number().min(0) })).min(1, "Add at least one item"),
      })
      .parse(values);
    assertObjectId(data.supplier, "supplier");
    data.items.forEach((i) => assertObjectId(i.product, "product"));
    await connectDB();
    if (!(await Supplier.exists({ _id: data.supplier }))) throw new UserError("Supplier not found.");
    const total = data.items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
    const purchase = await withTransaction(async (session) => {
      const [p] = await Purchase.create([{ ...data, total, by: actor.id }], { session });
      for (const it of data.items) {
        await adjustStock({ productId: it.product, variantId: it.variantId || null, delta: it.quantity, type: "purchase", reason: "Purchase received", reference: data.reference, supplier: data.supplier, purchase: String(p._id), by: actor.id }, session);
        // Keep latest cost price for profit reports.
        await Product.updateOne({ _id: it.product }, { costPrice: it.unitCost }, { session });
      }
      return p;
    });
    await audit(actor, { action: "purchase", module: "suppliers", recordId: String(purchase._id), summary: `Purchase of ${data.items.length} item(s), Rs. ${total}` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Purchase recorded and stock updated" };
  });
}

/* ---------------------------- Reviews moderation --------------------------- */

export async function moderateReviewAction(id: string, status: "approved" | "rejected"): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("reviews", status === "approved" ? "approve" : "reject");
    await connectDB();
    const r = await Review.findByIdAndUpdate(id, { status }, { returnDocument: "after" }).lean();
    if (!r) throw new UserError("Review not found.");
    await recalcRating(String(r.product));
    await audit(actor, { action: status, module: "reviews", recordId: id });
    revalidatePath("/", "layout");
    return { ok: true, message: `Review ${status}` };
  });
}

export async function toggleReviewHomepageAction(id: string, on: boolean): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    await requirePermission("reviews", "approve");
    await connectDB();
    await Review.updateOne({ _id: id, status: "approved" }, { showOnHomepage: on });
    revalidatePath("/");
    return { ok: true, message: on ? "Shown on homepage" : "Removed from homepage" };
  });
}

export async function deleteReviewAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("reviews", "delete");
    await connectDB();
    const r = await Review.findByIdAndDelete(id).lean();
    if (r) await recalcRating(String(r.product));
    await audit(actor, { action: "delete", module: "reviews", recordId: id });
    return { ok: true, message: "Review deleted" };
  });
}

async function recalcRating(productId: string) {
  const agg = await Review.aggregate([{ $match: { product: new mongoose.Types.ObjectId(productId), status: "approved" } }, { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } }]);
  await Product.updateOne({ _id: productId }, { ratingAvg: Math.round((agg[0]?.avg ?? 0) * 10) / 10, ratingCount: agg[0]?.n ?? 0 });
}

