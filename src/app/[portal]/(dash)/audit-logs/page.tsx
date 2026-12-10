import { dashPage } from "@/lib/portal";
import { hasPermission, MODULES } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { AuditLog } from "@/models/system";
import { escapeRegex, formatDate } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, ListPagination, sp1, pageNum, LinkButton } from "@/components/dashboard/ui";

export const metadata = { title: "Audit Logs" };

export default async function AuditLogsPage({ params, searchParams }: PageProps<"/[portal]/audit-logs">) {
  const { base, staff } = await dashPage(params, "audit_logs");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const mod = sp1(sp, "module");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (q) filter.$or = [{ actorName: new RegExp(escapeRegex(q), "i") }, { action: new RegExp(escapeRegex(q), "i") }, { summary: new RegExp(escapeRegex(q), "i") }, { recordId: q }];
  if (mod) filter.module = mod;
  const [rows, total] = await Promise.all([AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 30).limit(30).lean(), AuditLog.countDocuments(filter)]);
  const qs = new URLSearchParams(Object.entries({ q, module: mod }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Immutable record of sign-ins, changes to products, orders, promotions, permissions and settings."
        actions={hasPermission(staff, "audit_logs", "export") && <LinkButton variant="outline" href={`/api/admin/export/audit?${qs}`}>Export Excel</LinkButton>}
      />
      <FilterBar
        action={`${base}/audit-logs`}
        q={q}
        placeholder="Search user, action, summary or record ID…"
        selects={[{ name: "module", label: "Module", value: mod, options: [{ value: "auth", label: "Auth" }, { value: "admins", label: "Admin & Permissions" }, ...MODULES.map((m) => ({ value: m.key, label: m.label })), { value: "promotions", label: "Promotions (older entries)" }] }]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "When", cell: (r) => <span className="whitespace-nowrap text-xs">{formatDate(r.createdAt, true)}</span> },
          { header: "User", cell: (r) => <><p className="font-medium">{r.actorName ?? "—"}</p><p className="text-xs text-muted-foreground">{r.actorRole}</p></> },
          { header: "Action", cell: (r) => <span className="rounded bg-navy-50 px-1.5 py-0.5 text-xs font-medium text-navy">{r.action}</span> },
          { header: "Module", cell: (r) => r.module },
          { header: "Summary", cell: (r) => <span className="text-xs">{r.summary}</span> },
          {
            header: "Changes",
            cell: (r) =>
              r.before || r.after ? (
                <details className="text-xs">
                  <summary className="cursor-pointer text-brand">View</summary>
                  <pre className="mt-1 max-h-60 max-w-md overflow-auto rounded bg-surface p-2 text-[11px]">{JSON.stringify({ before: r.before, after: r.after }, null, 2)}</pre>
                </details>
              ) : null,
          },
          { header: "IP", cell: (r) => <span className="font-mono text-xs">{r.ip}</span> },
        ]}
      />
      <ListPagination page={page} total={total} perPage={30} base={`${base}/audit-logs`} sp={sp} />
    </div>
  );
}
