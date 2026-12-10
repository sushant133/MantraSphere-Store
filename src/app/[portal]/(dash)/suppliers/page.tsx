import Link from "next/link";
import { Plus } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Supplier, Purchase } from "@/models/catalog";
import { productOptions } from "@/services/admin-options";
import { formatDate, formatNPR } from "@/lib/format";
import { PageHeader, Card, DataTable, LinkButton, sp1 } from "@/components/dashboard/ui";
import { SupplierForm, PurchaseForm } from "@/components/dashboard/catalog-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { deleteSupplierAction } from "@/actions/admin/catalog";

export const metadata = { title: "Suppliers & Purchases" };

export default async function SuppliersPage({ params, searchParams }: PageProps<"/[portal]/suppliers">) {
  const { base, staff } = await dashPage(params, "suppliers");
  const edit = sp1(await searchParams, "edit");
  await connectDB();
  const [suppliers, purchases] = await Promise.all([
    Supplier.find().sort({ name: 1 }).lean(),
    Purchase.find().sort({ createdAt: -1 }).limit(30).populate<{ supplier: { name: string } | null }>("supplier", "name").populate<{ by: { name: string } | null }>("by", "name").lean(),
  ]);
  const canPurchase = hasPermission(staff, "suppliers", "create") && hasPermission(staff, "inventory", "create");
  const products = canPurchase ? await productOptions() : [];
  const editing = edit && mongoose.isValidObjectId(edit) ? suppliers.find((s) => String(s._id) === edit) : null;
  const showForm = (edit === "new" && hasPermission(staff, "suppliers", "create")) || (editing && hasPermission(staff, "suppliers", "edit"));
  return (
    <div className="space-y-6">
      <PageHeader title="Suppliers & Purchases" actions={hasPermission(staff, "suppliers", "create") && <LinkButton href={`${base}/suppliers?edit=new`}><Plus className="size-4" /> New supplier</LinkButton>} />
      {showForm && (
        <Card title={editing ? `Edit ${editing.name}` : "New supplier"} actions={<Link href={`${base}/suppliers`} className="text-sm text-muted-foreground">Close</Link>}>
          <SupplierForm initial={editing ? JSON.parse(JSON.stringify({ ...editing, id: String(editing._id) })) : undefined} />
        </Card>
      )}
      <DataTable
        rows={suppliers}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Supplier", cell: (r) => <span className="font-medium text-navy">{r.name}</span> },
          { header: "Contact", cell: (r) => <span className="text-xs">{[r.contactPerson, r.phone, r.email].filter(Boolean).join(" · ")}</span> },
          { header: "PAN", cell: (r) => r.panNumber ?? "—" },
          {
            header: "",
            className: "text-right",
            cell: (r) => (
              <div className="flex justify-end gap-2">
                {hasPermission(staff, "suppliers", "edit") && <Link href={`${base}/suppliers?edit=${r._id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15">Edit</Link>}
                {hasPermission(staff, "suppliers", "delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteSupplierAction.bind(null, String(r._id))} confirm="Delete supplier?" destructive confirmLabel="Delete">Delete</ActionButton>}
              </div>
            ),
          },
        ]}
        empty="No suppliers yet."
      />
      {canPurchase && suppliers.length > 0 && (
        <Card title="Record a purchase" description="Receiving a purchase adds stock and updates each product's cost price.">
          <PurchaseForm suppliers={suppliers.map((s) => ({ value: String(s._id), label: s.name }))} products={products} />
        </Card>
      )}
      <Card title="Purchase records">
        <DataTable
          rows={purchases}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Date", cell: (r) => <span className="text-xs">{formatDate(r.purchasedAt, true)}</span> },
            { header: "Supplier", cell: (r) => r.supplier?.name },
            { header: "Reference", cell: (r) => r.reference ?? "—" },
            { header: "Items", cell: (r) => r.items.reduce((s, i) => s + i.quantity, 0) },
            { header: "Total", cell: (r) => formatNPR(r.total) },
            { header: "By", cell: (r) => <span className="text-xs">{r.by?.name}</span> },
          ]}
          empty="No purchases recorded."
        />
      </Card>
    </div>
  );
}
