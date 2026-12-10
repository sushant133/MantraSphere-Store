import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { ExternalLink } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Product, InventoryMovement } from "@/models/catalog";
import { categoryOptions, brandOptions } from "@/services/admin-options";
import { PageHeader, Card, DataTable } from "@/components/dashboard/ui";
import { ProductForm } from "@/components/dashboard/product-form";
import { ActionButton } from "@/components/shared/confirm-action";
import { deleteProductAction } from "@/actions/admin/catalog";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/[portal]/products/[id]">) {
  const { base, staff } = await dashPage(params, "products");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const p = await Product.findById(id).lean();
  if (!p) notFound();
  const [categories, brands, moves] = await Promise.all([categoryOptions(), brandOptions(), InventoryMovement.find({ product: id }).sort({ createdAt: -1 }).limit(10).lean()]);
  const canEdit = hasPermission(staff, "products", "edit");
  const initial = JSON.parse(
    JSON.stringify({
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      shortDescription: p.shortDescription ?? undefined,
      description: p.description ?? undefined,
      category: String(p.category),
      brand: p.brand ? String(p.brand) : "",
      regularPrice: p.regularPrice,
      sellingPrice: p.sellingPrice,
      discountPrice: p.discountPrice ?? undefined,
      costPrice: p.costPrice ?? undefined,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      images: (p.images ?? []).map((i) => ({ url: i.url, alt: i.alt ?? "" })),
      specifications: (p.specifications ?? []).map((s) => ({ key: s.key ?? "", value: s.value ?? "" })),
      hasVariants: p.hasVariants,
      variants: p.variants.map((v) => ({ _id: String(v._id), sku: v.sku, color: v.color ?? "", size: v.size ?? "", price: v.price ?? null, stock: v.stock, isActive: v.isActive !== false })),
      tags: p.tags,
      warranty: p.warranty ?? undefined,
      deliveryInfo: p.deliveryInfo ?? undefined,
      isFeatured: p.isFeatured,
      isNewArrival: p.isNewArrival,
      isBestSeller: p.isBestSeller,
      isTrending: p.isTrending,
      isActive: p.isActive,
      status: p.status,
      seoTitle: p.seo?.title ?? undefined,
      seoDescription: p.seo?.description ?? undefined,
    }),
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title={p.name}
        description={`SKU ${p.sku} · ${p.soldCount} sold · ${p.viewCount} views`}
        back={{ href: `${base}/products`, label: "Products" }}
        actions={
          <>
            {p.status === "published" && (
              <Link href={`/products/${p.slug}`} target="_blank" className="flex items-center gap-1 text-sm text-navy hover:text-brand">
                <ExternalLink className="size-4" /> View in store
              </Link>
            )}
            {hasPermission(staff, "products", "delete") && (
              <ActionButton action={deleteProductAction.bind(null, id)} confirm="Delete this product?" description="Products with orders are archived instead, to keep order history intact." destructive variant="destructive" confirmLabel="Delete">
                Delete
              </ActionButton>
            )}
          </>
        }
      />
      {canEdit ? (
        <ProductForm id={id} base={base} initial={initial} categories={categories} brands={brands} canPublish={hasPermission(staff, "products", "publish")} />
      ) : (
        <p className="rounded-xl border bg-white p-5 text-sm text-muted-foreground">You have view-only access to products.</p>
      )}
      <Card title="Recent stock movements" actions={hasPermission(staff, "inventory", "view") && <Link href={`${base}/inventory?product=${id}`} className="text-sm text-brand">Full history</Link>}>
        <DataTable
          rows={moves}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Date", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
            { header: "Type", cell: (r) => r.type },
            { header: "Change", cell: (r) => <span className={r.quantity < 0 ? "text-rose-600" : "text-emerald-600"}>{r.quantity > 0 ? "+" : ""}{r.quantity}</span> },
            { header: "Balance", cell: (r) => `${r.before} → ${r.after}` },
            { header: "Reason", cell: (r) => <span className="text-xs">{r.reason ?? r.reference}</span> },
          ]}
          empty="No movements yet."
        />
      </Card>
    </div>
  );
}
