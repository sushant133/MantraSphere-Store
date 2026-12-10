import { NextResponse, type NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { requirePermission, AuthError } from "@/lib/auth/guards";
import { Product, InventoryMovement } from "@/models/catalog";
import { User } from "@/models/user";
import { AuditLog } from "@/models/system";
import { toXlsx, toPdfTable, fileResponse, type ExportColumn } from "@/lib/export";
import { escapeRegex } from "@/lib/format";
import { buildReport, REPORT_KINDS, type ReportKind } from "@/services/reports";
import { resolveRange } from "@/services/analytics";
import { audit } from "@/lib/audit";
import type { ModuleKey } from "@/lib/permissions";

/** Exports (Excel / PDF). Every type checks its own `module:export` permission on the server. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/admin/export/[type]">) {
  const { type } = await ctx.params;
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") === "pdf" ? "pdf" : "xlsx";
  const stamp = new Date().toISOString().slice(0, 10);
  const moduleFor: Record<string, ModuleKey> = { products: "products", customers: "customers", audit: "audit_logs", inventory: "inventory", report: "reports" };
  const mod = moduleFor[type];
  if (!mod) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  try {
    const staff = await requirePermission(mod, "export");
    await connectDB();
    let title = type;
    let columns: ExportColumn[] = [];
    let rows: Record<string, unknown>[] = [];
    let subtitle = `Generated ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })}`;
    const q = sp.get("q");

    if (type === "products") {
      const filter: Record<string, unknown> = {};
      if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), "i") }, { sku: new RegExp(escapeRegex(q), "i") }];
      if (sp.get("status")) filter.status = sp.get("status");
      const ps = await Product.find(filter).populate<{ category: { name: string; slug: string } | null }>("category", "name slug").populate<{ brand: { name: string } | null }>("brand", "name").lean();
      title = "Products";
      // Same column keys as the bulk import template, so an export can be edited and re-imported.
      columns = [
        { header: "sku", key: "sku", width: 16 },
        { header: "name", key: "name", width: 36 },
        { header: "category_slug", key: "category", width: 20 },
        { header: "brand", key: "brand" },
        { header: "regular_price", key: "regularPrice", width: 13 },
        { header: "selling_price", key: "sellingPrice", width: 13 },
        { header: "discount_price", key: "discountPrice", width: 13 },
        { header: "cost_price", key: "costPrice", width: 12 },
        { header: "stock", key: "stock", width: 9 },
        { header: "status", key: "status", width: 11 },
        { header: "short_description", key: "shortDescription", width: 40 },
        { header: "image_urls", key: "images", width: 40 },
        { header: "tags", key: "tags", width: 24 },
      ];
      rows = ps.map((p) => ({
        sku: p.sku,
        name: p.name,
        category: p.category?.slug,
        brand: p.brand?.name ?? "",
        regularPrice: p.regularPrice,
        sellingPrice: p.sellingPrice,
        discountPrice: p.discountPrice ?? "",
        costPrice: p.costPrice ?? "",
        stock: p.hasVariants ? p.variants.reduce((s, v) => s + v.stock, 0) : p.stock,
        status: p.status,
        shortDescription: p.shortDescription ?? "",
        images: (p.images ?? []).map((i) => i.url).join(" | "),
        tags: (p.tags ?? []).join(", "),
      }));
    } else if (type === "customers") {
      const us = await User.find({ kind: "customer" }).sort({ createdAt: -1 }).lean();
      title = "Customers";
      columns = [
        { header: "Name", key: "name" },
        { header: "Email", key: "email", width: 28 },
        { header: "Phone", key: "phone", width: 14 },
        { header: "Status", key: "status", width: 10 },
        { header: "Marketing consent", key: "consent", width: 12 },
        { header: "Registered", key: "createdAt", width: 18 },
      ];
      rows = us.map((u) => ({ name: u.name, email: u.email, phone: u.phone, status: u.status, consent: u.marketingConsent ? "Yes" : "No", createdAt: u.createdAt }));
    } else if (type === "audit") {
      const filter: Record<string, unknown> = {};
      if (sp.get("module")) filter.module = sp.get("module");
      const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(10000).lean();
      title = "Audit log";
      columns = [
        { header: "When", key: "createdAt", width: 18 },
        { header: "User", key: "actorName" },
        { header: "Role", key: "actorRole", width: 14 },
        { header: "Action", key: "action", width: 16 },
        { header: "Module", key: "module", width: 14 },
        { header: "Record", key: "recordId", width: 26 },
        { header: "Summary", key: "summary", width: 40 },
        { header: "IP", key: "ip", width: 15 },
      ];
      rows = logs.map((l) => ({ ...l, createdAt: l.createdAt }));
    } else if (type === "inventory") {
      const moves = await InventoryMovement.find({}).sort({ createdAt: -1 }).limit(10000).populate<{ product: { name: string; sku: string } | null }>("product", "name sku").lean();
      title = "Inventory history";
      columns = [
        { header: "Date", key: "date", width: 18 },
        { header: "Product", key: "product", width: 34 },
        { header: "SKU", key: "sku", width: 14 },
        { header: "Type", key: "type", width: 11 },
        { header: "Change", key: "qty", width: 9 },
        { header: "Before", key: "before", width: 9 },
        { header: "After", key: "after", width: 9 },
        { header: "Reason", key: "reason", width: 30 },
      ];
      rows = moves.map((m) => ({ date: m.createdAt, product: m.product?.name, sku: m.product?.sku, type: m.type, qty: m.quantity, before: m.before, after: m.after, reason: m.reason ?? m.reference }));
    } else if (type === "report") {
      const kind = sp.get("kind") as ReportKind;
      if (!REPORT_KINDS.some(([k]) => k === kind)) return NextResponse.json({ error: "Unknown report" }, { status: 400 });
      const range = resolveRange(sp.get("range") ?? undefined, sp.get("from") ?? undefined, sp.get("to") ?? undefined);
      const group = (["day", "week", "month", "year"].includes(sp.get("group") ?? "") ? sp.get("group") : "day") as "day";
      const rep = await buildReport(kind, range.start, range.end, group);
      title = rep.title;
      subtitle = `${range.label} · ${subtitle}`;
      columns = rep.columns;
      rows = rep.totals ? [...rep.rows, rep.totals] : rep.rows;
    }

    await audit(staff, { action: "export", module: mod, summary: `Exported ${title} (${format})` });
    const name = `mantrasphere-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${stamp}.${format}`;
    if (format === "pdf") return fileResponse(await toPdfTable(title, subtitle, columns, rows), name, "pdf");
    return fileResponse(await toXlsx(title, columns, rows), name, "xlsx");
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[export]", e);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
