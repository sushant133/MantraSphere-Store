import Link from "next/link";
import { Download } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { Order } from "@/models/order";
import { escapeRegex, formatDate, formatNPR } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, LinkButton, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ params, searchParams }: PageProps<"/[portal]/customers">) {
  const { base, staff } = await dashPage(params, "customers");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = { kind: "customer" };
  if (q) filter.$or = ["name", "email", "phone"].map((f) => ({ [f]: new RegExp(escapeRegex(q), "i") }));
  if (status) filter.status = status;
  const [rows, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).lean(), User.countDocuments(filter)]);
  const stats = await Order.aggregate([{ $match: { user: { $in: rows.map((r) => r._id) }, status: { $nin: ["cancelled", "rejected"] } } }, { $group: { _id: "$user", n: { $sum: 1 }, spent: { $sum: "$total" } } }]);
  const sm = new Map(stats.map((s) => [String(s._id), s]));
  return (
    <div>
      <PageHeader title="Customers" description={`${total} registered customer(s)`} actions={hasPermission(staff, "customers", "export") && <LinkButton variant="outline" href="/api/admin/export/customers"><Download className="size-4" /> Export</LinkButton>} />
      <FilterBar action={`${base}/customers`} q={q} placeholder="Name, email or phone…" selects={[{ name: "status", label: "Status", value: status, options: [{ value: "active", label: "Active" }, { value: "blocked", label: "Blocked" }] }]} />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Customer", cell: (r) => <><Link href={`${base}/customers/${r._id}`} className="font-medium text-navy hover:text-brand">{r.name}</Link><p className="text-xs text-muted-foreground">{r.email}</p></> },
          { header: "Phone", cell: (r) => r.phone },
          { header: "Orders", cell: (r) => sm.get(String(r._id))?.n ?? 0 },
          { header: "Spent", cell: (r) => formatNPR(sm.get(String(r._id))?.spent ?? 0) },
          { header: "Joined", cell: (r) => <span className="text-xs">{formatDate(r.createdAt)}</span> },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]}
      />
      <ListPagination page={page} total={total} perPage={25} base={`${base}/customers`} sp={sp} />
    </div>
  );
}
