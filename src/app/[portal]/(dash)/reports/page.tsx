import Link from "next/link";
import { Download } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { resolveRange } from "@/services/analytics";
import { buildReport, REPORT_KINDS, type ReportKind } from "@/services/reports";
import { formatDate } from "@/lib/format";
import { PageHeader, Card, LinkButton, sp1 } from "@/components/dashboard/ui";
import { RangeFilter } from "@/components/dashboard/range-filter";
import { cn } from "@/lib/utils";

export const metadata = { title: "Reports" };

const MONEY = new Set(["gross", "discounts", "shipping", "tax", "net", "total", "revenue", "spent", "amount", "cost", "costValue", "retailValue", "costedRevenue", "cogs", "gross", "product", "cart", "coupon", "discount", "refunded"]);

export default async function ReportsPage({ params, searchParams }: PageProps<"/[portal]/reports">) {
  const { base, staff } = await dashPage(params, "reports");
  const sp = await searchParams;
  const kind = (REPORT_KINDS.some(([k]) => k === sp1(sp, "kind")) ? sp1(sp, "kind") : "sales") as ReportKind;
  const group = (["day", "week", "month", "year"].includes(sp1(sp, "group") ?? "") ? sp1(sp, "group") : "day") as "day";
  const range = resolveRange(sp1(sp, "range"), sp1(sp, "from"), sp1(sp, "to"));
  const report = await buildReport(kind, range.start, range.end, group);
  const qs = new URLSearchParams({ kind, group, range: range.preset, ...(sp1(sp, "from") ? { from: sp1(sp, "from")! } : {}), ...(sp1(sp, "to") ? { to: sp1(sp, "to")! } : {}) }).toString();
  const fmt = (k: string, v: unknown) =>
    v instanceof Date || (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) ? formatDate(v as Date, true) : typeof v === "number" && MONEY.has(k) ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : String(v ?? "");
  const rows = report.totals ? [...report.rows, report.totals] : report.rows;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description={`${report.title} · ${range.label}`}
        actions={
          hasPermission(staff, "reports", "export") && (
            <>
              <LinkButton variant="outline" href={`/api/admin/export/report?${qs}`}><Download className="size-4" /> Excel</LinkButton>
              <LinkButton variant="outline" href={`/api/admin/export/report?${qs}&format=pdf`}><Download className="size-4" /> PDF</LinkButton>
            </>
          )
        }
      />
      <div className="flex flex-wrap gap-2">
        {REPORT_KINDS.map(([k, label]) => (
          <Link key={k} href={`${base}/reports?kind=${k}&range=${range.preset}`} className={cn("rounded-full px-3 py-1.5 text-sm ring-1", k === kind ? "bg-navy text-white ring-navy" : "bg-white ring-navy/15 hover:ring-navy")}>
            {label}
          </Link>
        ))}
      </div>
      <RangeFilter
        action={`${base}/reports`}
        preset={range.preset}
        from={sp1(sp, "from")}
        to={sp1(sp, "to")}
        extra={
          <>
            <input type="hidden" name="kind" value={kind} />
            {kind === "sales" && (
              <select name="group" defaultValue={group} className="h-9 rounded-lg border bg-white px-2 text-sm" aria-label="Group by">
                <option value="day">Daily</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
                <option value="year">Yearly</option>
              </select>
            )}
          </>
        }
      />
      <Card>
        {report.notes?.map((n) => <p key={n} className="mb-1 text-xs text-muted-foreground">ⓘ {n}</p>)}
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-surface/70 text-left text-xs uppercase text-muted-foreground">
              <tr>{report.columns.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2.5">{c.header}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.length === 0 && <tr><td colSpan={report.columns.length} className="px-3 py-10 text-center text-muted-foreground">No data for this period.</td></tr>}
              {rows.map((r, i) => (
                <tr key={i} className={cn(report.totals && i === rows.length - 1 && "bg-navy-50 font-semibold")}>
                  {report.columns.map((c) => <td key={c.key} className="whitespace-nowrap px-3 py-2">{fmt(c.key, r[c.key])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
