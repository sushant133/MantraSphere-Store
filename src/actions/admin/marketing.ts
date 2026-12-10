"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Promotion, FlashSale, Coupon, Banner, BANNER_SORT } from "@/models/marketing";
import { SAMPLE_SLIDES } from "@/lib/hero";
import { Product } from "@/models/catalog";
import { User } from "@/models/user";
import { AuthError, requirePermission } from "@/lib/auth/guards";
import { PROMOTION_KINDS, PROMOTION_MODULE, hasPermission, type Action, type ModuleKey } from "@/lib/permissions";
import { getStaff, type StaffSession } from "@/lib/auth/session";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { promotionSchema, couponSchema, bannerSchema, optStr, reqStr } from "@/lib/validations";
import { parseLocalDateTime, slugify } from "@/lib/format";
import { getSettings } from "@/services/settings";
import { audit } from "@/lib/audit";
import { notifyStaff } from "@/lib/notify";

type Campaign = "promotions" | "flash_sales";

/** Loads a campaign and checks `action` against its own feature (a promotion's kind decides which). */
async function loadCampaign(type: Campaign, id: string, action: Action) {
  assertObjectId(id);
  if (!(await getStaff())) throw new AuthError("Your admin session has expired. Please log in again.", 401);
  await connectDB();
  const M = (type === "promotions" ? Promotion : FlashSale) as typeof Promotion;
  const doc = await M.findById(id);
  if (!doc) throw new UserError("Not found.");
  const mod: ModuleKey = type === "promotions" ? PROMOTION_MODULE[doc.kind] : "flash_sales";
  return { doc, mod, actor: await requirePermission(mod, action) };
}

/**
 * Decides the approval state when a campaign is saved.
 * - Super Admin: may bypass approval entirely.
 * - If approval is required (setting), anything an Admin submits becomes "pending"
 *   and is NEVER public until a Super Admin / authorized approver approves it.
 * - If approval is not required, an Admin holding `publish` may publish directly.
 */
async function resolveApproval(actor: StaffSession, module: ModuleKey, intent: "draft" | "submit" | "publish") {
  if (intent === "draft") return { approvalStatus: "draft" as const, isPublished: false };
  const settings = await getSettings();
  const requireApproval = settings.promotions?.requireApproval !== false;
  if (actor.isSuperAdmin) return { approvalStatus: "approved" as const, isPublished: intent === "publish" || intent === "submit" };
  if (!requireApproval && hasPermission(actor, module, "publish")) return { approvalStatus: "approved" as const, isPublished: true };
  return { approvalStatus: "pending" as const, isPublished: false };
}

function dates(startsAt: string, endsAt: string) {
  const s = parseLocalDateTime(startsAt);
  const e = parseLocalDateTime(endsAt);
  if (!s || !e) throw new UserError("Enter valid start and end date/time.");
  if (e <= s) throw new UserError("End date must be after the start date.");
  return { startsAt: s, endsAt: e };
}

async function uniqueSlug(model: { exists(f: Record<string, unknown>): PromiseLike<unknown> }, base: string, excludeId?: string | null) {
  let slug = slugify(base) || "campaign";
  let i = 1;
  while (await model.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) slug = `${slugify(base)}-${++i}`;
  return slug;
}

/* -------------------------------- Promotions ------------------------------- */

export async function savePromotionAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const mod = PROMOTION_MODULE[z.enum(PROMOTION_KINDS).parse(raw.kind)];
    const actor = await requirePermission(mod, id ? "edit" : "create");
    const data = promotionSchema.parse(raw);
    if (data.intent === "publish") await requirePermission(mod, "publish");
    // Changing the kind moves a campaign to another feature, so the one it is leaving must be editable too.
    const before = id ? (await loadCampaign("promotions", id, "edit")).doc.toObject() : null;
    // Pictures belong to the Banners permission. Without it, a campaign keeps the ones it has.
    if (!hasPermission(actor, "banners", "edit")) Object.assign(data, { bannerImage: before?.bannerImage, desktopBanner: before?.desktopBanner, mobileBanner: before?.mobileBanner });
    await connectDB();
    const { startsAt, endsAt } = dates(data.startsAt, data.endsAt);
    const approval = await resolveApproval(actor, mod, data.intent);
    const slug = await uniqueSlug(Promotion, data.slug || data.name, id);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { intent, ...rest } = data;
    const doc = {
      ...rest,
      slug,
      startsAt,
      endsAt,
      couponCode: data.couponCode?.toUpperCase() || undefined,
      minOrderAmount: data.minOrderAmount ?? 0,
      maxDiscount: data.maxDiscount ?? null,
      ...approval,
      ...(approval.approvalStatus === "approved" ? { approvedBy: actor.id, approvedAt: new Date(), rejectionReason: null } : {}),
    };
    let recId = id;
    if (id && before) {
      await Promotion.updateOne({ _id: id }, doc);
      await audit(actor, { action: "update", module: mod, recordId: id, summary: `${data.name} → ${approval.approvalStatus}`, before: { discountValue: before.discountValue, startsAt: before.startsAt, endsAt: before.endsAt, approvalStatus: before.approvalStatus }, after: { discountValue: data.discountValue, startsAt, endsAt, approvalStatus: approval.approvalStatus } });
    } else {
      const p = await Promotion.create({ ...doc, createdBy: actor.id });
      recId = String(p._id);
      await audit(actor, { action: "create", module: mod, recordId: recId, summary: `${data.name} (${data.kind}) → ${approval.approvalStatus}` });
    }
    if (approval.approvalStatus === "pending") {
      await notifyStaff(mod, "promotion_approval", `Promotion awaiting approval: ${data.name}`, `Submitted by ${actor.name}`, `/promotions/${recId}`);
    }
    revalidatePath("/", "layout");
    const msg = approval.approvalStatus === "pending" ? "Submitted for approval. It will go live only after approval." : approval.isPublished ? "Promotion published — it goes live on its start date." : "Saved as draft";
    return { ok: true, message: msg, redirect: id ? undefined : `../promotions/${recId}` };
  });
}

async function decide(type: Campaign, id: string, decision: "approved" | "rejected", reason?: string): Promise<ActionResult> {
  const { doc, mod, actor } = await loadCampaign(type, id, decision === "approved" ? "approve" : "reject");
  if (!actor.isSuperAdmin && String(doc.createdBy) === actor.id) throw new UserError("You cannot approve or reject your own campaign.");
  if (doc.approvalStatus !== "pending" && !actor.isSuperAdmin) throw new UserError("Only pending campaigns can be reviewed.");
  const before = { approvalStatus: doc.approvalStatus, isPublished: doc.isPublished };
  doc.approvalStatus = decision;
  if (decision === "approved") {
    doc.approvedBy = new mongoose.Types.ObjectId(actor.id);
    doc.approvedAt = new Date();
    doc.rejectionReason = undefined;
    doc.isPublished = actor.isSuperAdmin || hasPermission(actor, mod, "publish");
  } else {
    doc.isPublished = false;
    doc.rejectionReason = reason?.slice(0, 500) || "No reason given";
  }
  await doc.save();
  await audit(actor, { action: decision === "approved" ? "approve" : "reject", module: mod, recordId: id, summary: `${doc.name}${reason ? `: ${reason}` : ""}`, before, after: { approvalStatus: doc.approvalStatus, isPublished: doc.isPublished } });
  if (doc.createdBy) {
    const creator = await User.findById(doc.createdBy).select("_id").lean();
    if (creator) {
      const { Notification } = await import("@/models/system");
      await Notification.create({ audience: "staff", user: creator._id, type: "promotion_decision", title: `${doc.name} was ${decision}`, message: reason, link: `/${type === "promotions" ? "promotions" : "flash-sales"}/${id}` });
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, message: decision === "approved" ? (doc.isPublished ? "Approved and published" : "Approved (awaiting publish)") : "Rejected" };
}

export async function approvePromotionAction(id: string) {
  return runAction(() => decide("promotions", id, "approved"));
}
export async function rejectPromotionAction(id: string, reason?: string) {
  return runAction(() => decide("promotions", id, "rejected", reason));
}
export async function approveFlashSaleAction(id: string) {
  return runAction(() => decide("flash_sales", id, "approved"));
}
export async function rejectFlashSaleAction(id: string, reason?: string) {
  return runAction(() => decide("flash_sales", id, "rejected", reason));
}

async function setPublished(type: Campaign, id: string, publish: boolean): Promise<ActionResult> {
  const { doc, mod, actor } = await loadCampaign(type, id, publish ? "publish" : "unpublish");
  if (publish && doc.approvalStatus !== "approved") throw new UserError("Only approved campaigns can be published.");
  doc.isPublished = publish;
  await doc.save();
  await audit(actor, { action: publish ? "publish" : "unpublish", module: mod, recordId: id, summary: doc.name });
  revalidatePath("/", "layout");
  return { ok: true, message: publish ? "Published" : "Unpublished" };
}
export async function setPromotionPublishedAction(id: string, publish: boolean) {
  return runAction(() => setPublished("promotions", id, publish));
}
export async function setFlashSalePublishedAction(id: string, publish: boolean) {
  return runAction(() => setPublished("flash_sales", id, publish));
}

export async function deletePromotionAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { doc, mod, actor } = await loadCampaign("promotions", id, "delete");
    await doc.deleteOne();
    await audit(actor, { action: "delete", module: mod, recordId: id, summary: doc.name });
    revalidatePath("/", "layout");
    return { ok: true, message: "Promotion deleted", redirect: "../promotions" };
  });
}

/* -------------------------------- Flash sales ------------------------------ */

const flashSchema = z.object({
  name: reqStr("Name", 120),
  slug: optStr(120),
  description: optStr(1000),
  banner: optStr(500),
  startsAt: reqStr("Start"),
  endsAt: reqStr("End"),
  items: z
    .array(z.object({ product: z.string(), salePrice: z.number().min(0), quantityLimit: z.number().int().min(1), perCustomerLimit: z.number().int().min(0) }))
    .min(1, "Add at least one product"),
  intent: z.enum(["draft", "submit", "publish"]).default("draft"),
});

export async function saveFlashSaleAction(id: string | null, values: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    if (id) assertObjectId(id);
    const actor = await requirePermission("flash_sales", id ? "edit" : "create");
    const data = flashSchema.parse(values);
    if (data.intent === "publish") await requirePermission("flash_sales", "publish");
    data.items.forEach((i) => assertObjectId(i.product, "product"));
    if (new Set(data.items.map((i) => i.product)).size !== data.items.length) throw new UserError("Each product can appear only once.");
    await connectDB();
    const { startsAt, endsAt } = dates(data.startsAt, data.endsAt);
    const products = await Product.find({ _id: { $in: data.items.map((i) => i.product) } }).select("sellingPrice discountPrice name").lean();
    for (const it of data.items) {
      const p = products.find((x) => String(x._id) === it.product);
      if (!p) throw new UserError("A selected product no longer exists.");
      const base = p.discountPrice && p.discountPrice < p.sellingPrice ? p.discountPrice : p.sellingPrice;
      if (it.salePrice >= base) throw new UserError(`Flash price for "${p.name}" must be below its current price (Rs. ${base}).`);
    }
    const approval = await resolveApproval(actor, "flash_sales", data.intent);
    const slug = await uniqueSlug(FlashSale, data.slug || data.name, id);
    let items = data.items.map((i) => ({ ...i, remaining: i.quantityLimit }));
    if (id) {
      // Preserve sold quantities when editing.
      const existing = await FlashSale.findById(id).lean();
      if (!existing) throw new UserError("Flash sale not found.");
      items = data.items.map((i) => {
        const old = existing.items.find((x) => String(x.product) === i.product);
        const sold = old ? old.quantityLimit - old.remaining : 0;
        return { ...i, remaining: Math.max(0, i.quantityLimit - sold) };
      });
    }
    const doc = {
      name: data.name,
      slug,
      description: data.description,
      banner: data.banner,
      startsAt,
      endsAt,
      items,
      ...approval,
      ...(approval.approvalStatus === "approved" ? { approvedBy: actor.id, approvedAt: new Date() } : {}),
    };
    let recId = id;
    if (id) await FlashSale.updateOne({ _id: id }, doc);
    else recId = String((await FlashSale.create({ ...doc, createdBy: actor.id }))._id);
    await audit(actor, { action: id ? "update" : "create", module: "flash_sales", recordId: recId!, summary: `${data.name} → ${approval.approvalStatus}` });
    if (approval.approvalStatus === "pending") await notifyStaff("flash_sales", "promotion_approval", `Flash sale awaiting approval: ${data.name}`, `Submitted by ${actor.name}`, `/flash-sales/${recId}`);
    revalidatePath("/", "layout");
    return { ok: true, message: approval.approvalStatus === "pending" ? "Submitted for approval" : approval.isPublished ? "Flash sale scheduled" : "Saved as draft", data: { id: recId! } };
  });
}

export async function deleteFlashSaleAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("flash_sales", "delete");
    await connectDB();
    const f = await FlashSale.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "flash_sales", recordId: id, summary: f?.name });
    revalidatePath("/", "layout");
    return { ok: true, message: "Flash sale deleted", redirect: "../flash-sales" };
  });
}

/* ---------------------------------- Coupons -------------------------------- */

export async function saveCouponAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("coupons", id ? "edit" : "create");
    const data = couponSchema.parse(raw);
    if (data.type === "percentage" && (data.value ?? 0) > 100) throw new UserError("Percentage cannot exceed 100.");
    if (data.type !== "free_shipping" && !data.value) throw new UserError("Enter the discount value.");
    await connectDB();
    const startsAt = parseLocalDateTime(data.startsAt);
    const endsAt = parseLocalDateTime(data.endsAt);
    if (startsAt && endsAt && endsAt <= startsAt) throw new UserError("Expiry must be after the start date.");
    let customers: mongoose.Types.ObjectId[] = [];
    if (data.customerEmails) {
      const emails = data.customerEmails.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
      const users = await User.find({ kind: "customer", email: { $in: emails } }).select("_id email").lean();
      const missing = emails.filter((e) => !users.some((u) => u.email === e));
      if (missing.length) throw new UserError(`No customer account for: ${missing.slice(0, 3).join(", ")}`);
      customers = users.map((u) => u._id as mongoose.Types.ObjectId);
    }
    if (data.category === "customer_specific" && !customers.length) throw new UserError("Add at least one customer email for a customer-specific coupon.");
    if (data.isActive && !(id ? true : hasPermission(actor, "coupons", "publish"))) data.isActive = false;
    const doc = {
      code: data.code,
      description: data.description,
      category: data.category,
      type: data.type,
      value: data.type === "free_shipping" ? 0 : data.value,
      minOrderValue: data.minOrderValue ?? 0,
      maxDiscount: data.maxDiscount ?? null,
      usageLimit: data.usageLimit ?? null,
      perCustomerLimit: data.perCustomerLimit ?? 1,
      startsAt,
      endsAt,
      products: data.products,
      categories: data.categories,
      customers,
      combinableWithPromotions: data.combinableWithPromotions,
      isActive: data.isActive,
    };
    if (id) {
      const before = await Coupon.findById(id).lean();
      if (before && before.isActive !== data.isActive) await requirePermission("coupons", data.isActive ? "publish" : "unpublish");
      await Coupon.updateOne({ _id: id }, doc);
    } else await Coupon.create({ ...doc, createdBy: actor.id });
    await audit(actor, { action: id ? "update" : "create", module: "coupons", recordId: id ?? undefined, summary: data.code });
    revalidatePath("/", "layout");
    return { ok: true, message: "Coupon saved", redirect: "?" };
  });
}

export async function toggleCouponAction(id: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("coupons", active ? "publish" : "unpublish");
    await connectDB();
    await Coupon.updateOne({ _id: id }, { isActive: active });
    await audit(actor, { action: active ? "activate" : "deactivate", module: "coupons", recordId: id });
    return { ok: true, message: active ? "Coupon activated" : "Coupon deactivated" };
  });
}

export async function deleteCouponAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("coupons", "delete");
    await connectDB();
    const c = await Coupon.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "coupons", recordId: id, summary: c?.code });
    return { ok: true, message: "Coupon deleted" };
  });
}

/* ---------------------------------- Banners -------------------------------- */

export async function saveBannerAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("banners", id ? "edit" : "create");
    const data = bannerSchema.parse(raw);
    await connectDB();
    const startsAt = parseLocalDateTime(data.startsAt);
    const endsAt = parseLocalDateTime(data.endsAt);
    if (startsAt && endsAt && endsAt <= startsAt) throw new UserError("End date must be after the start date.");
    if (!data.showText && !data.desktopImage) throw new UserError("Upload a desktop image, or turn on the banner text.");
    const existing = id ? await Banner.findById(id).lean() : null;
    if (id && !existing) throw new UserError("Banner not found.");
    if ((existing?.isPublished ?? false) !== data.isPublished) await requirePermission("banners", data.isPublished ? "publish" : "unpublish");
    // Blank fields are stored as null: Mongoose drops undefined, which would keep the old image or link.
    const optional = { subheading: data.subheading ?? null, description: data.description ?? null, buttonText: data.buttonText ?? null, link: data.link ?? null, desktopImage: data.desktopImage ?? null, mobileImage: data.mobileImage ?? null };
    const doc = { ...data, ...optional, startsAt, endsAt };
    if (id) await Banner.updateOne({ _id: id }, doc);
    else await Banner.create({ ...doc, createdBy: actor.id });
    await audit(actor, { action: id ? "update" : "create", module: "banners", recordId: id ?? undefined, summary: data.heading });
    revalidatePath("/", "layout");
    return { ok: true, message: "Banner saved", redirect: "?" };
  });
}

export async function toggleBannerAction(id: string, published: boolean): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("banners", published ? "publish" : "unpublish");
    await connectDB();
    const b = await Banner.findByIdAndUpdate(id, { isPublished: !!published }).lean();
    if (!b) throw new UserError("Banner not found.");
    await audit(actor, { action: published ? "publish" : "unpublish", module: "banners", recordId: id, summary: b.heading });
    revalidatePath("/", "layout");
    return { ok: true, message: published ? "Banner enabled" : "Banner disabled" };
  });
}

export async function moveBannerAction(id: string, direction: "up" | "down"): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("banners", "edit");
    await connectDB();
    const b = await Banner.findById(id).lean();
    if (!b) throw new UserError("Banner not found.");
    const list = await Banner.find({ position: b.position }).sort(BANNER_SORT).select("_id").lean();
    const i = list.findIndex((x) => String(x._id) === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return { ok: true };
    [list[i], list[j]] = [list[j], list[i]];
    await Banner.bulkWrite(list.map((x, order) => ({ updateOne: { filter: { _id: x._id }, update: { $set: { order } } } })));
    await audit(actor, { action: "update", module: "banners", recordId: id, summary: `${b.heading} moved ${direction}` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Order updated" };
  });
}

/** Copies the built-in sample banners into the database so they can be edited, reordered and replaced. */
export async function createDefaultBannersAction(): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("banners", "create");
    await requirePermission("banners", "publish");
    await connectDB();
    if (await Banner.exists({ position: "hero_default" })) throw new UserError("Default banners already exist.");
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    await Banner.create(SAMPLE_SLIDES.map(({ id, ...s }, order) => ({ ...s, theme: s.theme as "navy", position: "hero_default" as const, order, isPublished: true, createdBy: actor.id })));
    await audit(actor, { action: "create", module: "banners", summary: "Default hero banners created from samples" });
    revalidatePath("/", "layout");
    return { ok: true, message: "Default banners are ready to edit" };
  });
}

export async function deleteBannerAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("banners", "delete");
    await connectDB();
    const b = await Banner.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "banners", recordId: id, summary: b?.heading });
    revalidatePath("/", "layout");
    return { ok: true, message: "Banner deleted" };
  });
}
