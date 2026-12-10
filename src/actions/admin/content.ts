"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Setting, CmsPage, ShippingZone, ShippingProvider, Location, Notification, Inquiry, HOMEPAGE_SECTION_KEYS } from "@/models/system";
import { requirePermission } from "@/lib/auth/guards";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { bool, optStr, reqStr, optNum, strList } from "@/lib/validations";
import { slugify } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { getStaff } from "@/lib/auth/session";
import { HERO_INTERVAL, HERO_MODES } from "@/lib/hero";
import { SOCIAL_PLATFORMS, isGoogleMapsUrl, isSocialUrl, parseMapEmbed, whatsappUrl, INQUIRY_STATUSES, type InquiryStatus, type SocialKey } from "@/lib/contact";
import { audit } from "@/lib/audit";
import { getSettings } from "@/services/settings";
import { staffNotificationFilter } from "@/services/staff-notifications";

/* --------------------------------- Homepage -------------------------------- */

export async function saveHomepageSectionsAction(values: { key: string; title: string; enabled: boolean; order: number; limit: number }[]): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("cms", "manage_settings");
    const data = z
      .array(z.object({ key: z.enum(HOMEPAGE_SECTION_KEYS), title: z.string().trim().min(1).max(60), enabled: z.boolean(), order: z.number().int(), limit: z.number().int().min(0).max(24) }))
      .parse(values);
    await connectDB();
    const before = (await getSettings()).homepageSections;
    await Setting.updateOne({ key: "site" }, { homepageSections: data }, { upsert: true });
    await audit(actor, { action: "settings_changed", module: "cms", summary: "Homepage sections updated", before, after: data });
    revalidatePath("/", "layout");
    return { ok: true, message: "Homepage updated" };
  });
}

/* --------------------------------- CMS pages ------------------------------- */

export async function saveCmsPageAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("cms", id ? "edit" : "create");
    const data = z
      .object({
        title: reqStr("Title", 120),
        slug: optStr(80),
        body: z.string().max(50000).default(""),
        faqQ: strList,
        faqA: strList,
        isPublished: bool,
        seoTitle: optStr(160),
        seoDescription: optStr(320),
      })
      .parse(raw);
    await connectDB();
    const slug = slugify(data.slug || data.title);
    if (!slug) throw new UserError("Enter a valid slug.");
    const existing = id ? await CmsPage.findById(id).lean() : null;
    if ((existing?.isPublished ?? false) !== data.isPublished) await requirePermission("cms", data.isPublished ? "publish" : "unpublish");
    const faqs = data.faqQ.map((q, i) => ({ question: q.trim(), answer: (data.faqA[i] ?? "").trim() })).filter((f) => f.question);
    const doc = { title: data.title, slug, body: data.body, faqs, isPublished: data.isPublished, seo: { title: data.seoTitle, description: data.seoDescription }, updatedBy: actor.id };
    let recId = id;
    if (id) await CmsPage.updateOne({ _id: id }, doc);
    else recId = String((await CmsPage.create(doc))._id);
    await audit(actor, { action: id ? "update" : "create", module: "cms", recordId: recId!, summary: data.title });
    revalidatePath("/", "layout");
    return { ok: true, message: "Page saved", redirect: id ? undefined : `../cms/${recId}` };
  });
}

export async function deleteCmsPageAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("cms", "delete");
    await connectDB();
    const p = await CmsPage.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "cms", recordId: id, summary: p?.title });
    revalidatePath("/", "layout");
    return { ok: true, message: "Page deleted", redirect: "../cms" };
  });
}

/* --------------------------------- Shipping -------------------------------- */

export async function saveZoneAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("shipping", id ? "edit" : "create");
    const data = z
      .object({ name: reqStr("Zone name", 80), provinces: strList, districts: strList, fee: z.coerce.number().min(0), freeAbove: optNum, estimatedDays: optStr(60), priority: z.coerce.number().int().default(0), isActive: bool })
      .parse(raw);
    await connectDB();
    const doc = { ...data, freeAbove: data.freeAbove ?? null };
    if (id) await ShippingZone.updateOne({ _id: id }, doc);
    else await ShippingZone.create(doc);
    await audit(actor, { action: id ? "update" : "create", module: "shipping", recordId: id ?? undefined, summary: `Zone ${data.name}: Rs. ${data.fee}` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Delivery zone saved", redirect: "?" };
  });
}

export async function deleteZoneAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("shipping", "delete");
    await connectDB();
    await ShippingZone.deleteOne({ _id: id });
    await audit(actor, { action: "delete", module: "shipping", recordId: id });
    return { ok: true, message: "Zone deleted" };
  });
}

export async function saveProviderAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("shipping", id ? "edit" : "create");
    const data = z
      .object({
        name: reqStr("Name", 80),
        phone: optStr(30),
        trackingUrlTemplate: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().refine((u) => u.startsWith("https://") && u.includes("{tracking}"), "Use an https URL containing {tracking}").optional()),
        isActive: bool,
      })
      .parse(raw);
    await connectDB();
    if (id) await ShippingProvider.updateOne({ _id: id }, data);
    else await ShippingProvider.create(data);
    await audit(actor, { action: id ? "update" : "create", module: "shipping", summary: `Courier ${data.name}` });
    return { ok: true, message: "Courier saved", redirect: "?" };
  });
}

export async function deleteProviderAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("shipping", "delete");
    await connectDB();
    await ShippingProvider.deleteOne({ _id: id });
    await audit(actor, { action: "delete", module: "shipping", recordId: id, summary: "Courier deleted" });
    return { ok: true, message: "Courier deleted" };
  });
}

export async function saveLocationAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("shipping", "manage_settings");
    const data = z
      .object({ type: z.enum(["province", "district", "municipality"]), name: reqStr("Name", 100), parent: optStr(30), wards: optNum })
      .parse(formToObject(fd));
    await connectDB();
    if (data.type !== "province") {
      if (!data.parent || !mongoose.isValidObjectId(data.parent)) throw new UserError(`Choose the parent ${data.type === "district" ? "province" : "district"}.`);
    }
    await Location.create({ type: data.type, name: data.name, parent: data.type === "province" ? undefined : data.parent, wards: data.wards });
    await audit(actor, { action: "create", module: "shipping", summary: `Location ${data.type}: ${data.name}` });
    return { ok: true, message: `${data.type} added`, redirect: "?" };
  });
}

export async function toggleLocationAction(id: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("shipping", "manage_settings");
    await connectDB();
    await Location.updateOne({ _id: id }, { isActive: active });
    await audit(actor, { action: active ? "enable" : "disable", module: "shipping", recordId: id, summary: "Location" });
    return { ok: true, message: active ? "Enabled" : "Disabled" };
  });
}

/* --------------------------------- Settings -------------------------------- */

const social = (key: SocialKey) => {
  const { label, hosts } = SOCIAL_PLATFORMS.find((p) => p.key === key)!;
  return optStr(300).refine((v) => !v || isSocialUrl(key, v), `Enter a full ${label} link, e.g. https://${hosts[0]}/…`);
};

const settingsSections = {
  general: z.object({
    storeName: reqStr("Store name", 80),
    tagline: optStr(200),
    logo: optStr(500),
    "announcement.enabled": bool,
    "announcement.text": optStr(200),
    "announcement.link": optStr(300),
    "footer.about": optStr(600),
    "footer.copyright": optStr(200),
    "seo.title": optStr(160),
    "seo.description": optStr(320),
  }),
  contact: z.object({
    "contact.phone": optStr(40).refine((v) => !v || /^\+?[\d\s()-]{7,}$/.test(v), "Enter a valid phone number"),
    "contact.email": optStr(120).refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid email"),
    "contact.address": optStr(300),
    "contact.whatsapp": optStr(40).refine((v) => !v || whatsappUrl(v) !== null, "Enter a mobile number with country code"),
    "contact.hours": optStr(200),
    "contact.responseTime": optStr(120),
    "contact.supportNote": optStr(600),
    "contact.mapEmbed": optStr(2000).transform((v, ctx) => {
      if (!v) return undefined;
      const url = parseMapEmbed(v);
      if (!url) ctx.addIssue({ code: "custom", message: "Paste the code from Google Maps → Share → Embed a map" });
      return url ?? undefined;
    }),
    "contact.mapUrl": optStr(500).refine((v) => !v || isGoogleMapsUrl(v), "Enter a Google Maps link"),
    "social.facebook": social("facebook"),
    "social.instagram": social("instagram"),
    "social.tiktok": social("tiktok"),
    "social.youtube": social("youtube"),
    "social.linkedin": social("linkedin"),
  }),
  hero: z.object({
    "hero.mode": z.enum(HERO_MODES),
    "hero.autoplay": bool,
    "hero.intervalSeconds": z.coerce.number().int().min(HERO_INTERVAL.min, `Use at least ${HERO_INTERVAL.min} seconds`).max(HERO_INTERVAL.max, `Use at most ${HERO_INTERVAL.max} seconds`),
  }),
  company: z.object({
    "company.name": reqStr("Company name", 120),
    "company.address": optStr(300),
    "company.pan": z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\d{9}$/, "PAN must be 9 digits").optional()),
    "company.vatNumber": optStr(30),
    "company.phone": optStr(40),
    "company.email": optStr(120),
    "tax.vatRegistered": bool,
    "tax.vatEnabled": bool,
    "tax.vatRate": z.coerce.number().min(0).max(100),
    "tax.pricesIncludeTax": bool,
  }),
  payments: z.object({
    "payments.cod.enabled": bool,
    "payments.cod.maxOrderAmount": optNum,
    "payments.esewa.enabled": bool,
    "payments.khalti.enabled": bool,
    "payments.fonepay.enabled": bool,
    "payments.bank_transfer.enabled": bool,
    "payments.bank_transfer.instructions": optStr(1000),
  }),
  promotions: z.object({ "promotions.requireApproval": bool, "promotions.allowCouponWithPromotions": bool }),
  shipping: z.object({ "shipping.defaultFee": z.coerce.number().min(0), "shipping.freeShippingAbove": z.coerce.number().min(0), "shipping.estimatedDays": optStr(60) }),
  notifications: z.object({ "notifications.emailOnNewOrder": bool, "notifications.emailOnLowStock": bool, "notifications.adminEmails": optStr(1000) }),
} as const;

export async function saveSettingsAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const section = String(raw.section ?? "") as keyof typeof settingsSections;
    if (!(section in settingsSections)) throw new UserError("Unknown settings section.");
    // Some sections are delegated to their own module's manage_settings; the rest need settings:manage_settings.
    // Contact details accept either permission.
    const delegated = ({ payments: "payments", shipping: "shipping", hero: "banners", contact: "support" } as const)[section as string];
    const viaSettings = section === "contact" && hasPermission(await getStaff(), "settings", "manage_settings");
    const actor = await requirePermission(viaSettings || !delegated ? "settings" : delegated, "manage_settings");
    const data = settingsSections[section].parse(raw) as Record<string, unknown>;
    if (section === "promotions" && !actor.isSuperAdmin) throw new UserError("Only the Super Admin can change the promotion approval policy.");
    if (section === "company" && data["tax.vatEnabled"] && !data["tax.vatRegistered"]) throw new UserError("VAT can only be charged when the business is VAT-registered.");
    if (section === "company" && data["tax.vatRegistered"] && !data["company.vatNumber"]) throw new UserError("Enter the VAT registration number.");
    if (section === "notifications") {
      const emails = String(data["notifications.adminEmails"] ?? "").split(/[\s,;]+/).filter(Boolean);
      if (emails.some((e) => !z.string().email().safeParse(e).success)) throw new UserError("One of the admin emails is invalid.");
      data["notifications.adminEmails"] = emails;
    }
    await connectDB();
    const before = await Setting.findOne({ key: "site" }).lean();
    // Fields submitted blank must be removed: Mongoose silently drops undefined values from $set.
    const cleared = Object.keys(data).filter((k) => data[k] === undefined && k in raw);
    await Setting.updateOne(
      { key: "site" },
      { $set: data, ...(cleared.length ? { $unset: Object.fromEntries(cleared.map((k) => [k, 1])) } : {}) },
      { upsert: true },
    );
    await audit(actor, { action: "settings_changed", module: "settings", summary: `Updated ${section} settings`, before: pick(before, Object.keys(data)), after: data });
    revalidatePath("/", "layout");
    return { ok: true, message: "Settings saved" };
  });
}

function pick(obj: unknown, paths: string[]) {
  const out: Record<string, unknown> = {};
  for (const p of paths) out[p] = p.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
  return out;
}

/* ----------------------------- Customer inquiries -------------------------- */

export async function setInquiryStatusAction(id: string, status: InquiryStatus): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("support", "edit");
    const next = z.enum(INQUIRY_STATUSES).parse(status);
    await connectDB();
    const before = await Inquiry.findByIdAndUpdate(id, { status: next, handledBy: actor.id }).lean();
    if (!before) throw new UserError("Inquiry not found.");
    await audit(actor, { action: "update", module: "support", recordId: id, summary: `Inquiry "${before.subject}" → ${next.replace("_", " ")}`, before: { status: before.status }, after: { status: next } });
    return { ok: true, message: "Inquiry updated" };
  });
}

export async function deleteInquiryAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    assertObjectId(id);
    const actor = await requirePermission("support", "delete");
    await connectDB();
    const q = await Inquiry.findByIdAndDelete(id).lean();
    await audit(actor, { action: "delete", module: "support", recordId: id, summary: q?.subject });
    return { ok: true, message: "Inquiry deleted" };
  });
}

/* ------------------------------- Notifications ----------------------------- */

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("notifications", "view");
    await connectDB();
    await Notification.updateMany({ ...staffNotificationFilter(actor), readBy: { $ne: actor.id } }, { $addToSet: { readBy: actor.id } });
    revalidatePath("/", "layout");
    return { ok: true, message: "All caught up" };
  });
}
