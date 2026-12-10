import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requirePermission, AuthError } from "@/lib/auth/guards";
import { Product, Category, Brand } from "@/models/catalog";
import { slugify } from "@/lib/format";
import { categoryPathFor } from "@/services/catalog";
import { adjustStock } from "@/services/orders";
import { audit } from "@/lib/audit";

const MAX_ROWS = 2000;
const rowSchema = z
  .object({
    sku: z.string().trim().min(1).max(60),
    name: z.string().trim().min(1).max(200),
    category_slug: z.string().trim().min(1),
    brand: z.string().trim().max(80).optional(),
    regular_price: z.coerce.number().min(0),
    selling_price: z.coerce.number().min(0),
    discount_price: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).optional()),
    cost_price: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).optional()),
    stock: z.preprocess((v) => (v === "" || v == null ? 0 : v), z.coerce.number().int().min(0)),
    status: z.preprocess((v) => (v === "" || v == null ? "draft" : String(v).toLowerCase()), z.enum(["draft", "published"])),
    short_description: z.string().max(500).optional(),
    image_urls: z.string().optional(),
    tags: z.string().optional(),
  })
  .refine((r) => r.selling_price <= r.regular_price, { message: "selling_price exceeds regular_price" });

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); rows.push(row); row = []; cur = "";
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  try {
    const staff = await requirePermission("products", "import");
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Upload a .xlsx or .csv file" }, { status: 400 });
    if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "File too large (max 5 MB)" }, { status: 413 });
    const buf = Buffer.from(await file.arrayBuffer());
    let table: string[][];
    if (file.name.toLowerCase().endsWith(".csv")) table = parseCsv(buf.toString("utf8"));
    else {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as unknown as ArrayBuffer);
      const ws = wb.worksheets[0];
      table = [];
      ws?.eachRow((r) => table.push((r.values as ExcelJS.CellValue[]).slice(1).map(cellText)));
    }
    if (table.length < 2) return NextResponse.json({ error: "The file has no data rows." }, { status: 400 });
    const header = table[0].map((h) => h.trim().toLowerCase());
    const body = table.slice(1, MAX_ROWS + 1);

    await connectDB();
    const cats = new Map((await Category.find().select("slug").lean()).map((c) => [c.slug, String(c._id)]));
    const brandCache = new Map((await Brand.find().select("name").lean()).map((b) => [b.name.toLowerCase(), String(b._id)]));
    const pathCache = new Map<string, Awaited<ReturnType<typeof categoryPathFor>>>();
    let created = 0, updated = 0;
    const errors: { row: number; error: string }[] = [];

    for (let i = 0; i < body.length; i++) {
      const rowNo = i + 2;
      const obj: Record<string, string> = {};
      header.forEach((h, j) => (obj[h] = (body[i][j] ?? "").trim()));
      const parsed = rowSchema.safeParse(obj);
      if (!parsed.success) {
        errors.push({ row: rowNo, error: parsed.error.issues.map((x) => `${x.path.join(".") || "row"}: ${x.message}`).join("; ") });
        continue;
      }
      const r = parsed.data;
      const catId = cats.get(r.category_slug);
      if (!catId) {
        errors.push({ row: rowNo, error: `Unknown category_slug "${r.category_slug}"` });
        continue;
      }
      let brandId: string | undefined;
      if (r.brand) {
        brandId = brandCache.get(r.brand.toLowerCase());
        if (!brandId) {
          const b = await Brand.create({ name: r.brand, slug: `${slugify(r.brand)}-${Date.now().toString(36)}` });
          brandId = String(b._id);
          brandCache.set(r.brand.toLowerCase(), brandId);
        }
      }
      if (!pathCache.has(catId)) pathCache.set(catId, await categoryPathFor(catId));
      const images = (r.image_urls ?? "").split("|").map((u) => u.trim()).filter((u) => /^https:\/\//.test(u)).map((url) => ({ url, alt: r.name }));
      const doc = {
        name: r.name,
        category: catId,
        categoryPath: pathCache.get(catId),
        brand: brandId ?? null,
        regularPrice: r.regular_price,
        sellingPrice: r.selling_price,
        discountPrice: r.discount_price ?? null,
        costPrice: r.cost_price ?? null,
        status: r.status,
        shortDescription: r.short_description,
        ...(images.length ? { images } : {}),
        tags: (r.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
      };
      try {
        const sku = r.sku.toUpperCase();
        const existing = await Product.findOne({ sku }).lean();
        if (existing) {
          await Product.updateOne({ _id: existing._id }, doc);
          if (!existing.hasVariants && r.stock !== existing.stock) {
            await adjustStock({ productId: String(existing._id), delta: r.stock - existing.stock, type: "adjustment", reason: "Bulk import", by: staff.id });
          }
          updated++;
        } else {
          let slug = slugify(r.name);
          if (await Product.exists({ slug })) slug = `${slug}-${sku.toLowerCase()}`;
          const p = await Product.create({ ...doc, sku, slug, stock: 0, createdBy: staff.id });
          if (r.stock > 0) await adjustStock({ productId: String(p._id), delta: r.stock, type: "in", reason: "Bulk import opening stock", by: staff.id });
          created++;
        }
      } catch (e) {
        errors.push({ row: rowNo, error: (e as Error).message.slice(0, 200) });
      }
    }
    await audit(staff, { action: "import", module: "products", summary: `Bulk import: ${created} created, ${updated} updated, ${errors.length} errors` });
    return NextResponse.json({ created, updated, errors, truncated: table.length - 1 > MAX_ROWS });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[import]", e);
    return NextResponse.json({ error: "Import failed" }, { status: 500 });
  }
}
