import Link from "next/link";
import { Download } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Product, InventoryMovement } from "@/models/catalog";
import { productOptions } from "@/services/admin-options";
import { formatDate } from "@/lib/format";
import { PageHeader, Card, DataTable, LinkButton, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StockForm } from "@/components/dashboard/catalog-forms";

export const metadata = { title: "Inventory" };

export default async function InventoryPage({ params, searchParams }: PageProps<"/[portal]/inventory">) {
  const { base, staff } = await dashPage(params, "inventory");
  const sp = await searchParams;
  const filter = sp1(sp, "filter");
  const product = sp1(sp, "product");
  const type = sp1(sp, "type");
  const page = pageNum(sp);
  await connectDB();
  const alertFilter =
    filter === "out"
      ? { isActive: true, $or: [{ hasVariants: { $ne: true }, stock: { $lte: 0 } }, { hasVariants: true, "variants.stock": { $not: { $gt: 0 } } }] }
      : { isActive: true, hasVariants: { $ne: true }, $expr: { $lte: ["$stock", "$lowStockThreshold"] } };
  const moveFilter: Record<string, unknown> = {};
  if (product && mongoose.isValidObjectId(product)) moveFilter.product = product;
  if (type) moveFilter.type = type;
  const [alerts, outCount, lowCount, moves, total, options] = await Promise.all([
    Product.find(alertFilter).sort({ stock: 1 }).limit(50).select("name sku stock lowStockThreshold hasVariants variants").lean(),
    Product.countDocuments({ isActive: true, $or: [{ hasVariants: { $ne: true }, stock: { $lte: 0 } }, { hasVariants: true, "variants.stock": { $not: { $gt: 0 } } }] }),
    Product.countDocuments({ isActive: true, hasVariants: { $ne: true }, $expr: { $lte: ["$stock", "$lowStockThreshold"] } }),
    InventoryMovement.find(moveFilter).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).populate<{ product: { name: string; sku: string } | null }>("product", "name sku").populate<{ by: { name: string } | null }>("by", "name").lean(),
    InventoryMovement.countDocuments(moveFilter),
    hasPermission(staff, "inventory", "create") || hasPermission(staff, "inventory", "edit") ? productOptions() : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        description="Stock in, stock out, adjustments and a full movement ledger. Sales, cancellations and returns are recorded automatically."
        actions={hasPermission(staff, "inventory", "export") && <LinkButton variant="outline" href="/api/admin/export/inventory"><Download className="size-4" /> Export history</LinkButton>}
      />
      {options.length > 0 && (
        <Card title="Record stock movement">
          <StockForm products={options} defaultProduct={product} />
        </Card>
      )}
      <Card
        title={filter === "out" ? `Out of stock (${outCount})` : `Low stock alerts (${lowCount})`}
        actions={
          <div className="flex gap-2 text-sm">
            <Link href={`${base}/inventory?filter=low`} className={filter !== "out" ? "font-semibold text-brand" : "text-muted-foreground"}>Low ({lowCount})</Link>
            <Link href={`${base}/inventory?filter=out`} className={filter === "out" ? "font-semibold text-brand" : "text-muted-foreground"}>Out ({outCount})</Link>
          </div>
        }
      >
        <DataTable
          rows={alerts}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Product", cell: (r) => <Link href={`${base}/products/${r._id}`} className="font-medium text-navy hover:text-brand">{r.name}</Link> },
            { header: "SKU", cell: (r) => r.sku },
            { header: "Stock", cell: (r) => <b className="text-rose-600">{r.hasVariants ? r.variants.reduce((s, v) => s + v.stock, 0) : r.stock}</b> },
            { header: "Alert at", cell: (r) => r.lowStockThreshold },
            { header: "", cell: (r) => <Link href={`${base}/inventory?product=${r._id}`} className="text-xs text-brand">History</Link> },
          ]}
          empty="All good — nothing below threshold."
        />
      </Card>
      <Card title="Inventory history" actions={product && <Link href={`${base}/inventory`} className="text-sm text-muted-foreground">Clear product filter</Link>}>
        <form method="get" className="mb-3 flex gap-2">
          {product && <input type="hidden" name="product" value={product} />}
          <select name="type" defaultValue={type ?? ""} className="h-9 rounded-lg border bg-white px-2 text-sm">
            <option value="">All movement types</option>
            {["in", "out", "adjustment", "sale", "cancel", "return", "purchase"].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="h-9 rounded-lg bg-navy px-3 text-sm text-white">Filter</button>
        </form>
        <DataTable
          rows={moves}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Date", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
            { header: "Product", cell: (r) => <span className="text-sm">{r.product?.name} <span className="text-xs text-muted-foreground">{r.product?.sku}</span></span> },
            { header: "Type", cell: (r) => <span className="rounded bg-navy-50 px-1.5 py-0.5 text-xs text-navy">{r.type}</span> },
            { header: "Change", cell: (r) => <b className={r.quantity < 0 ? "text-rose-600" : "text-emerald-600"}>{r.quantity > 0 ? "+" : ""}{r.quantity}</b> },
            { header: "Balance", cell: (r) => `${r.before} → ${r.after}` },
            { header: "Reason / ref", cell: (r) => <span className="text-xs">{[r.reason, r.reference].filter(Boolean).join(" · ")}</span> },
            { header: "By", cell: (r) => <span className="text-xs">{r.by?.name ?? "System"}</span> },
          ]}
        />
        <ListPagination page={page} total={total} perPage={25} base={`${base}/inventory`} sp={sp} />
      </Card>
    </div>
  );
}
