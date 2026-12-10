import Link from "next/link";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { ReturnRequest } from "@/models/order";
import { formatDate } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";
import { ReturnDecisionForm } from "@/components/dashboard/sales-forms";

export const metadata = { title: "Returns & Cancellations" };

export default async function ReturnsAdminPage({ params, searchParams }: PageProps<"/[portal]/returns">) {
  const { base, staff } = await dashPage(params, "returns");
  const sp = await searchParams;
  const status = sp1(sp, "status");
  const type = sp1(sp, "type");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  const [rows, total] = await Promise.all([
    ReturnRequest.find(filter).sort({ status: 1, createdAt: -1 }).skip((page - 1) * 20).limit(20).populate<{ order: { _id: unknown; orderNumber: string; total: number; status: string } | null }>("order", "orderNumber total status").populate<{ user: { name: string } | null }>("user", "name").lean(),
    ReturnRequest.countDocuments(filter),
  ]);
  const canDecide = hasPermission(staff, "returns", "approve") || hasPermission(staff, "returns", "reject");
  return (
    <div>
      <PageHeader title="Returns & Cancellations" description="Review customer requests. Approved cancellations restock automatically; completed returns restock when items are received." />
      <FilterBar
        action={`${base}/returns`}
        selects={[
          { name: "status", label: "Status", value: status, options: ["pending", "approved", "rejected", "completed"].map((s) => ({ value: s, label: s })) },
          { name: "type", label: "Type", value: type, options: [{ value: "return", label: "Return" }, { value: "cancellation", label: "Cancellation" }] },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Requested", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
          { header: "Order", cell: (r) => r.order && <Link href={`${base}/orders/${r.order._id}`} className="font-medium text-navy hover:text-brand">{r.order.orderNumber}</Link> },
          { header: "Type", cell: (r) => <span className="capitalize">{r.type}</span> },
          {
            header: "Reason",
            cell: (r) => (
              <div className="max-w-xs text-xs">
                <p>{r.reason}</p>
                {r.images?.map((src) => (
                  <a key={src} href={src} target="_blank" className="mr-1 text-brand underline">photo</a>
                ))}
                {r.adminNote && <p className="mt-1 text-muted-foreground">Note: {r.adminNote}</p>}
              </div>
            ),
          },
          { header: "Customer", cell: (r) => <span className="text-xs">{r.user?.name}</span> },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          { header: "", cell: (r) => canDecide && <ReturnDecisionForm id={String(r._id)} status={r.status} type={r.type} defaultRefund={r.order?.total ?? 0} /> },
        ]}
        empty="No requests."
      />
      <ListPagination page={page} total={total} perPage={20} base={`${base}/returns`} sp={sp} />
    </div>
  );
}
