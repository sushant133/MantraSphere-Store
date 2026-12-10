import Link from "next/link";
import { CreditCard, Clock, XCircle, CheckCircle2 } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Payment, PAYMENT_METHODS } from "@/models/order";
import { formatDate, formatNPR } from "@/lib/format";
import { gatewayCredentialStatus } from "@/services/settings";
import { PageHeader, DataTable, FilterBar, ListPagination, StatCard, sp1, pageNum, LinkButton } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";
import { ActionButton } from "@/components/shared/confirm-action";
import { verifyPaymentAction } from "@/actions/admin/sales";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ params, searchParams }: PageProps<"/[portal]/payments">) {
  const { base, staff } = await dashPage(params, "payments");
  const sp = await searchParams;
  const status = sp1(sp, "status");
  const method = sp1(sp, "method");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status === "pending" ? { $in: ["pending", "initiated"] } : status;
  if (method) filter.method = method;
  const [rows, total, agg] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).populate<{ order: { _id: unknown; orderNumber: string } | null }>("order", "orderNumber").lean(),
    Payment.countDocuments(filter),
    Payment.aggregate([{ $group: { _id: "$status", n: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
  ]);
  const by = Object.fromEntries(agg.map((a) => [a._id, a])) as Record<string, { n: number; amount: number }>;
  const creds = gatewayCredentialStatus();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description="Gateway payments are verified server-to-server with eSewa / Khalti / Fonepay. COD and bank transfers are verified manually."
        actions={hasPermission(staff, "payments", "export") && hasPermission(staff, "reports", "export") && <LinkButton variant="outline" href="/api/admin/export/report?kind=payments&range=year">Export</LinkButton>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Completed" value={formatNPR(by.completed?.amount ?? 0)} hint={`${by.completed?.n ?? 0} payments`} icon={CheckCircle2} tone="green" href={`${base}/payments?status=completed`} />
        <StatCard label="Pending verification" value={(by.pending?.n ?? 0) + (by.initiated?.n ?? 0)} icon={Clock} tone="amber" href={`${base}/payments?status=pending`} />
        <StatCard label="Failed" value={by.failed?.n ?? 0} icon={XCircle} tone="red" href={`${base}/payments?status=failed`} />
        <StatCard label="Refunded" value={formatNPR((by.refunded?.amount ?? 0) + (by.partially_refunded?.amount ?? 0))} icon={CreditCard} tone="violet" href={`${base}/payments?status=refunded`} />
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        {(["esewa", "khalti", "fonepay"] as const).map((g) => (
          <span key={g} className={`rounded-full px-2.5 py-1 ring-1 ${creds[g] ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-100 text-slate-600 ring-slate-200"}`}>
            {g}: {creds[g] ? "credentials configured" : "not configured"}
          </span>
        ))}
        {hasPermission(staff, "settings", "manage_settings") && <Link href={`${base}/settings#payments`} className="text-brand">Payment method settings →</Link>}
      </div>
      <div>
        <FilterBar
          action={`${base}/payments`}
          selects={[
            { name: "status", label: "Status", value: status, options: ["pending", "completed", "failed", "refunded", "partially_refunded", "cancelled"].map((s) => ({ value: s, label: s.replace("_", " ") })) },
            { name: "method", label: "Method", value: method, options: PAYMENT_METHODS.map((m) => ({ value: m, label: m.replace("_", " ") })) },
          ]}
        />
        <DataTable
          rows={rows}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Date", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
            { header: "Order", cell: (r) => r.order && <Link href={`${base}/orders/${r.order._id}`} className="font-medium text-navy hover:text-brand">{r.order.orderNumber}</Link> },
            { header: "Method", cell: (r) => <span className="uppercase">{r.method.replace("_", " ")}</span> },
            { header: "Amount", cell: (r) => formatNPR(r.amount) },
            { header: "Reference", cell: (r) => <span className="font-mono text-xs">{r.gatewayTransactionId ?? r.bankReference ?? r.gatewayRef ?? "—"}</span> },
            { header: "Status", cell: (r) => <><StatusBadge status={r.status} />{r.failureReason && <p className="text-[11px] text-rose-600">{r.failureReason}</p>}</> },
            {
              header: "",
              cell: (r) =>
                ["cod", "bank_transfer"].includes(r.method) && ["pending", "initiated"].includes(r.status) && hasPermission(staff, "payments", "approve") ? (
                  <ActionButton size="xs" action={verifyPaymentAction.bind(null, String(r._id))} confirm="Mark payment as received?" description="Confirm the money has actually arrived.">Verify</ActionButton>
                ) : null,
            },
          ]}
        />
        <ListPagination page={page} total={total} perPage={25} base={`${base}/payments`} sp={sp} />
      </div>
    </div>
  );
}
