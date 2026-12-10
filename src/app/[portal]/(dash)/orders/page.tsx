import Link from "next/link";
import { Download } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Order, ORDER_STATUSES, PAYMENT_METHODS } from "@/models/order";
import { escapeRegex, formatDate, formatNPR } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, LinkButton, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";
import { resolveRange } from "@/services/analytics";

export const metadata = { title: "Orders" };

export default async function OrdersAdminPage({ params, searchParams }: PageProps<"/[portal]/orders">) {
  const { base, staff } = await dashPage(params, "orders");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const pay = sp1(sp, "payment");
  const method = sp1(sp, "method");
  const from = sp1(sp, "from");
  const to = sp1(sp, "to");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ orderNumber: rx }, { "customer.name": rx }, { "customer.phone": rx }, { "customer.email": rx }];
  }
  if (status === "processing") filter.status = { $in: ["confirmed", "processing"] };
  else if (status === "cancelled") filter.status = { $in: ["cancelled", "rejected"] };
  else if (status) filter.status = status;
  if (pay) filter.paymentStatus = pay;
  if (method) filter.paymentMethod = method;
  if (from || to) {
    const r = resolveRange("custom", from ?? "2000-01-01", to ?? new Date().toISOString().slice(0, 10));
    filter.createdAt = { $gte: r.start, $lte: r.end };
  }
  const [rows, total] = await Promise.all([Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).lean(), Order.countDocuments(filter)]);
  const qs = new URLSearchParams({ kind: "orders", range: "custom", from: from ?? "2000-01-01", to: to ?? new Date().toISOString().slice(0, 10) }).toString();
  return (
    <div>
      <PageHeader
        title="Orders"
        description={`${total} order(s)`}
        actions={hasPermission(staff, "orders", "export") && hasPermission(staff, "reports", "export") && (
          <>
            <LinkButton variant="outline" href={`/api/admin/export/report?${qs}`}><Download className="size-4" /> Excel</LinkButton>
            <LinkButton variant="outline" href={`/api/admin/export/report?${qs}&format=pdf`}><Download className="size-4" /> PDF</LinkButton>
          </>
        )}
      />
      <FilterBar
        action={`${base}/orders`}
        q={q}
        placeholder="Order no., customer name, phone or email…"
        selects={[
          { name: "status", label: "Status", value: status, options: ORDER_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, " ") })) },
          { name: "payment", label: "Payment", value: pay, options: ["pending", "paid", "failed", "refunded", "partially_refunded"].map((s) => ({ value: s, label: s.replace("_", " ") })) },
          { name: "method", label: "Method", value: method, options: PAYMENT_METHODS.map((s) => ({ value: s, label: s.replace("_", " ") })) },
        ]}
        extra={
          <>
            <input type="date" name="from" defaultValue={from} className="h-9 rounded-lg border bg-white px-2 text-sm" aria-label="From" />
            <input type="date" name="to" defaultValue={to} className="h-9 rounded-lg border bg-white px-2 text-sm" aria-label="To" />
          </>
        }
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Order", cell: (r) => <Link href={`${base}/orders/${r._id}`} className="font-semibold text-navy hover:text-brand">{r.orderNumber}</Link> },
          { header: "Date", cell: (r) => <span className="whitespace-nowrap text-xs">{formatDate(r.createdAt, true)}</span> },
          { header: "Customer", cell: (r) => <><p className="text-sm">{r.customer?.name}</p><p className="text-xs text-muted-foreground">{r.customer?.phone} · {r.shippingAddress?.district}</p></> },
          { header: "Items", cell: (r) => r.items.reduce((s, i) => s + i.quantity, 0) },
          { header: "Total", cell: (r) => <b>{formatNPR(r.total)}</b> },
          { header: "Payment", cell: (r) => <><p className="text-xs uppercase">{r.paymentMethod.replace("_", " ")}</p><StatusBadge status={r.paymentStatus} /></> },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]}
        empty="No orders match these filters."
      />
      <ListPagination page={page} total={total} perPage={25} base={`${base}/orders`} sp={sp} />
    </div>
  );
}
