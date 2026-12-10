import Link from "next/link";
import { DollarSign, ShoppingBag, Package, Users, UserCog, Clock, Loader, CheckCircle2, XCircle, CalendarDays, TrendingUp, AlertTriangle, Megaphone, Zap } from "lucide-react";
import { anyStaffPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/order";
import { dashboardOverview, salesSeries, topProducts, promotionPerformance, recentActivity, resolveRange } from "@/services/analytics";
import { PageHeader, StatCard, Card, DataTable } from "@/components/dashboard/ui";
import { RangeFilter } from "@/components/dashboard/range-filter";
import { RevenueChart, OrdersChart } from "@/components/dashboard/charts";
import { formatNPR, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/shared/misc";
import { sp1 } from "@/components/dashboard/ui";

export const metadata = { title: "Dashboard" };

export default async function DashboardHome({ params, searchParams }: PageProps<"/[portal]">) {
  const { base, staff } = await anyStaffPage(params);
  if (!hasPermission(staff, "dashboard", "view")) {
    return (
      <div>
        <PageHeader title={`Welcome, ${staff.name.split(" ")[0]}`} description={`You are signed in as ${staff.roleName}. Use the sidebar to open the modules assigned to you.`} />
      </div>
    );
  }
  const sp = await searchParams;
  const range = resolveRange(sp1(sp, "range"), sp1(sp, "from"), sp1(sp, "to"));
  await connectDB();
  const [o, series, top, promos, recent, activity] = await Promise.all([
    dashboardOverview(range.start, range.end),
    salesSeries(range.start, range.end),
    topProducts(range.start, range.end, 6),
    promotionPerformance(range.start, range.end, 5),
    Order.find({}).sort({ createdAt: -1 }).limit(8).select("orderNumber customer total status paymentStatus createdAt").lean(),
    staff.isSuperAdmin || hasPermission(staff, "audit_logs", "view") ? recentActivity(8) : Promise.resolve([]),
  ]);
  const canOrders = hasPermission(staff, "orders", "view");

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description={`Store performance · ${range.label}`} actions={<RangeFilter action={base} preset={range.preset} from={sp1(sp, "from")} to={sp1(sp, "to")} />} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Revenue" value={formatNPR(o.revenue)} icon={DollarSign} tone="green" hint={range.label} />
        <StatCard label="Orders" value={o.orders} icon={ShoppingBag} tone="navy" hint={range.label} href={canOrders ? `${base}/orders` : undefined} />
        <StatCard label="Sales today" value={formatNPR(o.todaySales)} icon={CalendarDays} tone="orange" hint={`${o.todayOrders} orders`} />
        <StatCard label="Monthly revenue" value={formatNPR(o.monthRevenue)} icon={TrendingUp} tone="violet" />
        <StatCard label="Discounts given" value={formatNPR(o.discounts)} icon={Megaphone} tone="amber" hint={range.label} />
        <StatCard label="Pending" value={o.byStatus.pending ?? 0} icon={Clock} tone="amber" href={canOrders ? `${base}/orders?status=pending` : undefined} />
        <StatCard label="Processing" value={(o.byStatus.processing ?? 0) + (o.byStatus.confirmed ?? 0)} icon={Loader} tone="navy" href={canOrders ? `${base}/orders?status=processing` : undefined} />
        <StatCard label="Delivered" value={o.byStatus.delivered ?? 0} icon={CheckCircle2} tone="green" href={canOrders ? `${base}/orders?status=delivered` : undefined} />
        <StatCard label="Cancelled" value={(o.byStatus.cancelled ?? 0) + (o.byStatus.rejected ?? 0)} icon={XCircle} tone="red" href={canOrders ? `${base}/orders?status=cancelled` : undefined} />
        <StatCard label="Low stock" value={o.lowStock} icon={AlertTriangle} tone="red" href={`${base}/inventory?filter=low`} />
        <StatCard label="Products" value={o.products} icon={Package} tone="navy" />
        <StatCard label="Customers" value={o.customers} icon={Users} tone="violet" />
        <StatCard label="Admins" value={o.admins} icon={UserCog} tone="navy" />
        <StatCard label="Active offers" value={o.activeOffers} icon={Megaphone} tone="orange" />
        <StatCard label="Active flash sales" value={o.activeFlash} icon={Zap} tone="orange" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Revenue" description={`Daily revenue (NPR) · ${range.label}`}>
          <RevenueChart data={series} />
        </Card>
        <Card title="Orders" description={`Orders per day · ${range.label}`}>
          <OrdersChart data={series} />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Top-selling products" className="xl:col-span-1">
          {top.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sales in this period.</p>
          ) : (
            <ol className="space-y-3">
              {top.map((t, i) => (
                <li key={String(t._id)} className="flex items-center gap-3 text-sm">
                  <span className="grid size-6 place-items-center rounded-full bg-navy-50 text-xs font-bold text-navy">{i + 1}</span>
                  <span className="flex-1 truncate">{t.name}</span>
                  <span className="text-xs text-muted-foreground">{t.qty} sold</span>
                  <span className="w-24 text-right font-semibold">{formatNPR(t.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="Recent orders" className="xl:col-span-2" actions={canOrders ? <Link href={`${base}/orders`} className="text-sm text-brand">View all</Link> : null}>
          <DataTable
            rows={recent}
            rowKey={(r) => String(r._id)}
            columns={[
              { header: "Order", cell: (r) => (canOrders ? <Link href={`${base}/orders/${r._id}`} className="font-medium text-navy hover:text-brand">{r.orderNumber}</Link> : r.orderNumber) },
              { header: "Customer", cell: (r) => r.customer?.name },
              { header: "Total", cell: (r) => formatNPR(r.total) },
              { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
              { header: "Date", cell: (r) => <span className="text-xs text-muted-foreground">{formatDate(r.createdAt, true)}</span> },
            ]}
            empty="No orders yet."
          />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Best-performing promotions" description={range.label}>
          {promos.length === 0 ? (
            <p className="text-sm text-muted-foreground">No promotion-driven orders in this period.</p>
          ) : (
            <DataTable
              rows={promos}
              rowKey={(r) => String(r._id)}
              columns={[
                { header: "Promotion", cell: (r) => r.name },
                { header: "Orders", cell: (r) => r.orders },
                { header: "Discount", cell: (r) => formatNPR(r.discount) },
                { header: "Revenue", cell: (r) => formatNPR(r.revenue) },
              ]}
            />
          )}
        </Card>
        {activity.length > 0 && (
          <Card title="Recent admin activity" actions={<Link href={`${base}/audit-logs`} className="text-sm text-brand">Audit log</Link>}>
            <ul className="space-y-2.5 text-sm">
              {activity.map((a) => (
                <li key={String(a._id)} className="flex items-start justify-between gap-3">
                  <span>
                    <b className="text-navy">{a.actorName ?? "System"}</b> <span className="text-muted-foreground">{a.action}</span> {a.module.replace(/_/g, " ")}
                    {a.summary && <span className="text-muted-foreground"> — {a.summary}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDate(a.createdAt, true)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
