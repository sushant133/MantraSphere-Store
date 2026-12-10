import Link from "next/link";
import { Plus } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Brand, Product } from "@/models/catalog";
import { PageHeader, Card, DataTable, LinkButton, sp1 } from "@/components/dashboard/ui";
import { BrandForm } from "@/components/dashboard/catalog-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { deleteBrandAction } from "@/actions/admin/catalog";

export const metadata = { title: "Brands" };

export default async function BrandsPage({ params, searchParams }: PageProps<"/[portal]/brands">) {
  const { base, staff } = await dashPage(params, "brands");
  const edit = sp1(await searchParams, "edit");
  await connectDB();
  const [brands, counts] = await Promise.all([Brand.find().sort({ name: 1 }).lean(), Product.aggregate([{ $group: { _id: "$brand", n: { $sum: 1 } } }])]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n as number]));
  const editing = edit && mongoose.isValidObjectId(edit) ? brands.find((b) => String(b._id) === edit) : null;
  const showForm = (edit === "new" && hasPermission(staff, "brands", "create")) || (editing && hasPermission(staff, "brands", "edit"));
  return (
    <div className="space-y-6">
      <PageHeader title="Brands" actions={hasPermission(staff, "brands", "create") && <LinkButton href={`${base}/brands?edit=new`}><Plus className="size-4" /> New brand</LinkButton>} />
      {showForm && (
        <Card title={editing ? `Edit ${editing.name}` : "New brand"} actions={<Link href={`${base}/brands`} className="text-sm text-muted-foreground">Close</Link>}>
          <BrandForm initial={editing ? { id: String(editing._id), name: editing.name, slug: editing.slug, logo: editing.logo ?? "", description: editing.description ?? "", isActive: editing.isActive, isFeatured: editing.isFeatured } : undefined} />
        </Card>
      )}
      <DataTable
        rows={brands}
        rowKey={(r) => String(r._id)}
        columns={[
          {
            header: "Brand",
            cell: (r) => (
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center overflow-hidden rounded-lg border bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {r.logo ? <img src={r.logo} alt="" className="max-h-8 object-contain" /> : <span className="font-bold text-navy">{r.name[0]}</span>}
                </span>
                <span className="font-medium text-navy">{r.name}</span>
              </div>
            ),
          },
          { header: "Products", cell: (r) => countMap.get(String(r._id)) ?? 0 },
          { header: "Featured", cell: (r) => (r.isFeatured ? "Yes" : "—") },
          { header: "Status", cell: (r) => <StatusBadge status={r.isActive ? "active" : "inactive"} /> },
          {
            header: "",
            className: "text-right",
            cell: (r) => (
              <div className="flex justify-end gap-2">
                {hasPermission(staff, "brands", "edit") && <Link href={`${base}/brands?edit=${r._id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15">Edit</Link>}
                {hasPermission(staff, "brands", "delete") && (
                  <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteBrandAction.bind(null, String(r._id))} confirm={`Delete ${r.name}?`} destructive confirmLabel="Delete">
                    Delete
                  </ActionButton>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
