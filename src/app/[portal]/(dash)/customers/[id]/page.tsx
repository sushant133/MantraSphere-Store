import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { Order } from "@/models/order";
import { Review } from "@/models/catalog";
import { Address } from "@/models/customer";
import { formatDate, formatNPR } from "@/lib/format";
import { PageHeader, Card, DataTable, StatCard } from "@/components/dashboard/ui";
import { StatusBadge, Stars } from "@/components/shared/misc";
import { ActionButton } from "@/components/shared/confirm-action";
import { CustomerEditForm } from "@/components/dashboard/sales-forms";
import { setCustomerBlockedAction, deleteCustomerAction } from "@/actions/admin/sales";
import { ShoppingBag, DollarSign, Star } from "lucide-react";

export const metadata = { title: "Customer" };

export default async function CustomerDetail({ params }: PageProps<"/[portal]/customers/[id]">) {
  const { base, staff } = await dashPage(params, "customers");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const c = await User.findOne({ _id: id, kind: "customer" }).lean();
  if (!c) notFound();
  const [orders, reviews, addresses] = await Promise.all([
    Order.find({ user: id }).sort({ createdAt: -1 }).limit(50).lean(),
    Review.find({ user: id }).sort({ createdAt: -1 }).limit(20).populate<{ product: { name: string } | null }>("product", "name").lean(),
    Address.find({ user: id }).lean(),
  ]);
  const valid = orders.filter((o) => !["cancelled", "rejected"].includes(o.status));
  const canOrders = hasPermission(staff, "orders", "view");
  return (
    <div className="space-y-6">
      <PageHeader
        title={c.name}
        description={`${c.email} · ${c.phone ?? ""} · joined ${formatDate(c.createdAt)} · last login ${formatDate(c.lastLoginAt, true)}`}
        back={{ href: `${base}/customers`, label: "Customers" }}
        actions={
          <>
            <StatusBadge status={c.status} />
            {hasPermission(staff, "customers", "edit") &&
              (c.status === "blocked" ? (
                <ActionButton action={setCustomerBlockedAction.bind(null, id, false)}>Unblock</ActionButton>
              ) : (
                <ActionButton action={setCustomerBlockedAction.bind(null, id, true)} confirm="Block this customer?" description="They will be signed out and unable to log in." destructive>Block</ActionButton>
              ))}
            {hasPermission(staff, "customers", "delete") && orders.length === 0 && (
              <ActionButton action={deleteCustomerAction.bind(null, id)} confirm="Delete this customer account?" destructive variant="destructive" confirmLabel="Delete">Delete</ActionButton>
            )}
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Orders" value={valid.length} icon={ShoppingBag} />
        <StatCard label="Lifetime spend" value={formatNPR(valid.reduce((s, o) => s + o.total, 0))} icon={DollarSign} tone="green" />
        <StatCard label="Reviews" value={reviews.length} icon={Star} tone="amber" />
      </div>
      {hasPermission(staff, "customers", "edit") && (
        <Card title="Edit details">
          <CustomerEditForm c={{ id, name: c.name, email: c.email, phone: c.phone ?? "" }} />
        </Card>
      )}
      <Card title="Purchase history">
        <DataTable
          rows={orders}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Order", cell: (r) => (canOrders ? <Link href={`${base}/orders/${r._id}`} className="font-medium text-navy hover:text-brand">{r.orderNumber}</Link> : r.orderNumber) },
            { header: "Date", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
            { header: "Items", cell: (r) => <span className="text-xs">{r.items.map((i) => `${i.name} ×${i.quantity}`).join(", ").slice(0, 80)}</span> },
            { header: "Total", cell: (r) => formatNPR(r.total) },
            { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
          empty="No orders yet."
        />
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Saved addresses">
          {addresses.length ? addresses.map((a) => (
            <p key={String(a._id)} className="mb-2 text-sm"><b>{a.label}</b>: {a.address.street}, Ward {a.address.ward}, {a.address.municipality}, {a.address.district}</p>
          )) : <p className="text-sm text-muted-foreground">None.</p>}
        </Card>
        <Card title="Reviews">
          {reviews.length ? reviews.map((r) => (
            <div key={String(r._id)} className="mb-2 text-sm">
              <Stars value={r.rating} /> <span className="text-xs text-muted-foreground">{r.product?.name} · {r.status}</span>
              <p className="text-xs">{r.comment}</p>
            </div>
          )) : <p className="text-sm text-muted-foreground">None.</p>}
        </Card>
      </div>
    </div>
  );
}
