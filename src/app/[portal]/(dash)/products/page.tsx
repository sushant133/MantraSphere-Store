import Link from "next/link";
import { Plus, Upload, Download } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/catalog";
import { escapeRegex, formatNPR } from "@/lib/format";
import { categoryOptions } from "@/services/admin-options";
import { totalStock } from "@/services/catalog";
import { PageHeader, DataTable, FilterBar, LinkButton, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { ProductImage, StatusBadge } from "@/components/shared/misc";
import { ActionButton } from "@/components/shared/confirm-action";
import { setProductStatusAction } from "@/actions/admin/catalog";

export const metadata = { title: "Products" };

export default async function ProductsAdminPage({ params, searchParams }: PageProps<"/[portal]/products">) {
  const { base, staff } = await dashPage(params, "products");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const cat = sp1(sp, "category");
  const stock = sp1(sp, "stock");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), "i") }, { sku: new RegExp(escapeRegex(q), "i") }];
  if (status === "inactive") filter.isActive = false;
  else if (status) filter.status = status;
  if (cat && /^[a-f0-9]{24}$/.test(cat)) filter.categoryPath = cat;
  if (stock === "out") filter.$and = [{ stock: { $lte: 0 } }, { $or: [{ hasVariants: false }, { "variants.stock": { $not: { $gt: 0 } } }] }];
  if (stock === "low") filter.$expr = { $lte: ["$stock", "$lowStockThreshold"] };
  const [rows, total, cats] = await Promise.all([
    Product.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * 20).limit(20).populate<{ category: { name: string } | null }>("category", "name").populate<{ brand: { name: string } | null }>("brand", "name").lean(),
    Product.countDocuments(filter),
    categoryOptions(),
  ]);
  const qs = new URLSearchParams(Object.entries({ q, status, category: cat }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        title="Products"
        description={`${total} product(s)`}
        actions={
          <>
            {hasPermission(staff, "products", "export") && <LinkButton variant="outline" href={`/api/admin/export/products?${qs}`}><Download className="size-4" /> Export</LinkButton>}
            {hasPermission(staff, "products", "import") && <LinkButton variant="outline" href={`${base}/products/import`}><Upload className="size-4" /> Bulk import</LinkButton>}
            {hasPermission(staff, "products", "create") && <LinkButton href={`${base}/products/new`}><Plus className="size-4" /> Add product</LinkButton>}
          </>
        }
      />
      <FilterBar
        action={`${base}/products`}
        q={q}
        placeholder="Search by name or SKU…"
        selects={[
          { name: "status", label: "Status", value: status, options: [{ value: "published", label: "Published" }, { value: "draft", label: "Draft" }, { value: "inactive", label: "Inactive" }] },
          { name: "category", label: "Category", value: cat, options: cats },
          { name: "stock", label: "Stock", value: stock, options: [{ value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" }] },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          {
            header: "Product",
            cell: (r) => (
              <div className="flex items-center gap-3">
                <span className="size-11 shrink-0 overflow-hidden rounded-lg border bg-surface p-0.5"><ProductImage src={r.images?.[0]?.url} alt={r.name} /></span>
                <div className="min-w-0">
                  <Link href={`${base}/products/${r._id}`} className="line-clamp-1 font-medium text-navy hover:text-brand">{r.name}</Link>
                  <p className="text-xs text-muted-foreground">{r.sku} · {r.brand?.name ?? "No brand"}</p>
                </div>
              </div>
            ),
          },
          { header: "Category", cell: (r) => <span className="text-xs">{r.category?.name}</span> },
          { header: "Price", cell: (r) => <><p className="font-medium">{formatNPR(r.discountPrice || r.sellingPrice)}</p>{r.regularPrice > r.sellingPrice && <p className="text-xs text-muted-foreground line-through">{formatNPR(r.regularPrice)}</p>}</> },
          {
            header: "Stock",
            cell: (r) => {
              const s = totalStock(r as never);
              return <span className={s <= 0 ? "font-semibold text-rose-600" : s <= (r.lowStockThreshold ?? 5) ? "font-semibold text-amber-600" : ""}>{s}{r.hasVariants ? ` (${r.variants.length} var.)` : ""}</span>;
            },
          },
          { header: "Sold", cell: (r) => r.soldCount },
          { header: "Status", cell: (r) => <StatusBadge status={!r.isActive ? "inactive" : r.status} /> },
          {
            header: "",
            className: "text-right",
            cell: (r) =>
              r.status === "published"
                ? hasPermission(staff, "products", "unpublish") && <ActionButton size="xs" action={setProductStatusAction.bind(null, String(r._id), "draft")}>Unpublish</ActionButton>
                : hasPermission(staff, "products", "publish") && <ActionButton size="xs" action={setProductStatusAction.bind(null, String(r._id), "published")}>Publish</ActionButton>,
          },
        ]}
        empty="No products match your filters."
      />
      <ListPagination page={page} total={total} perPage={20} base={`${base}/products`} sp={sp} />
    </div>
  );
}
