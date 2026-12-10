import Link from "next/link";
import { Plus } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Coupon } from "@/models/marketing";
import { User } from "@/models/user";
import { categoryOptions, productOptions } from "@/services/admin-options";
import { formatDate, formatNPR, toLocalDateTimeInput } from "@/lib/format";
import { PageHeader, Card, DataTable, LinkButton, sp1 } from "@/components/dashboard/ui";
import { CouponForm } from "@/components/dashboard/marketing-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { toggleCouponAction, deleteCouponAction } from "@/actions/admin/marketing";

export const metadata = { title: "Coupons" };

export default async function CouponsPage({ params, searchParams }: PageProps<"/[portal]/coupons">) {
  const { base, staff } = await dashPage(params, "coupons");
  const edit = sp1(await searchParams, "edit");
  await connectDB();
  const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
  const editing = edit && mongoose.isValidObjectId(edit) ? coupons.find((c) => String(c._id) === edit) : null;
  const showForm = (edit === "new" && hasPermission(staff, "coupons", "create")) || (editing && hasPermission(staff, "coupons", "edit"));
  const [products, categories, emails] = showForm
    ? await Promise.all([productOptions(), categoryOptions(), editing?.customers?.length ? User.find({ _id: { $in: editing.customers } }).select("email").lean() : Promise.resolve([])])
    : [[], [], []];
  const now = new Date();
  const state = (c: (typeof coupons)[number]) => (!c.isActive ? "inactive" : c.endsAt && c.endsAt < now ? "expired" : c.startsAt && c.startsAt > now ? "scheduled" : c.usageLimit != null && c.usedCount >= c.usageLimit ? "expired" : "active");
  return (
    <div className="space-y-6">
      <PageHeader title="Coupons" description="Percentage, fixed, free-shipping, first-order, festival and customer-specific coupons." actions={hasPermission(staff, "coupons", "create") && <LinkButton href={`${base}/coupons?edit=new`}><Plus className="size-4" /> New coupon</LinkButton>} />
      {showForm && (
        <Card title={editing ? `Edit ${editing.code}` : "New coupon"} actions={<Link href={`${base}/coupons`} className="text-sm text-muted-foreground">Close</Link>}>
          <CouponForm
            products={products.map(({ value, label }) => ({ value, label }))}
            categories={categories}
            canActivate={hasPermission(staff, "coupons", "publish")}
            initial={
              editing
                ? JSON.parse(
                    JSON.stringify({
                      ...editing,
                      id: String(editing._id),
                      startsAt: toLocalDateTimeInput(editing.startsAt),
                      endsAt: toLocalDateTimeInput(editing.endsAt),
                      products: editing.products.map(String),
                      categories: editing.categories.map(String),
                      customerEmails: emails.map((e) => e.email).join(", "),
                    }),
                  )
                : undefined
            }
          />
        </Card>
      )}
      <DataTable
        rows={coupons}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Code", cell: (r) => <><b className="font-mono text-navy">{r.code}</b><p className="text-xs capitalize text-muted-foreground">{r.category.replace("_", " ")}</p></> },
          { header: "Discount", cell: (r) => (r.type === "free_shipping" ? "Free shipping" : r.type === "percentage" ? `${r.value}%${r.maxDiscount ? ` (max ${formatNPR(r.maxDiscount)})` : ""}` : formatNPR(r.value)) },
          { header: "Min order", cell: (r) => (r.minOrderValue ? formatNPR(r.minOrderValue) : "—") },
          { header: "Used", cell: (r) => `${r.usedCount}${r.usageLimit != null ? ` / ${r.usageLimit}` : ""}` },
          { header: "Validity", cell: (r) => <span className="text-xs">{r.startsAt ? formatDate(r.startsAt) : "Now"} → {r.endsAt ? formatDate(r.endsAt) : "No expiry"}</span> },
          { header: "Status", cell: (r) => <StatusBadge status={state(r)} /> },
          {
            header: "",
            cell: (r) => (
              <div className="flex justify-end gap-1.5">
                {hasPermission(staff, "coupons", "edit") && <Link href={`${base}/coupons?edit=${r._id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15">Edit</Link>}
                {r.isActive
                  ? hasPermission(staff, "coupons", "unpublish") && <ActionButton size="xs" action={toggleCouponAction.bind(null, String(r._id), false)}>Deactivate</ActionButton>
                  : hasPermission(staff, "coupons", "publish") && <ActionButton size="xs" action={toggleCouponAction.bind(null, String(r._id), true)}>Activate</ActionButton>}
                {hasPermission(staff, "coupons", "delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteCouponAction.bind(null, String(r._id))} confirm={`Delete ${r.code}?`} destructive confirmLabel="Delete">Delete</ActionButton>}
              </div>
            ),
          },
        ]}
        empty="No coupons yet."
      />
    </div>
  );
}
