import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/order";
import { Coupon } from "@/models/marketing";
import { resolveRange, SALE_STATUSES } from "@/services/analytics";
import { buildReport } from "@/services/reports";
import { formatNPR } from "@/lib/format";
import { PageHeader, Card, DataTable, StatCard, LinkButton, sp1 } from "@/components/dashboard/ui";
import { RangeFilter } from "@/components/dashboard/range-filter";
import { DollarSign, Percent, Ticket, Target } from "lucide-react";

export const metadata = { title: "Promotion Analytics" };

export default async function PromotionAnalyticsPage({ params, searchParams }: PageProps<"/[portal]/promotions/analytics">) {
  const { base, staff } = await dashPage(params, "promotion_analytics");
  const sp = await searchParams;
  const range = resolveRange(sp1(sp, "range"), sp1(sp, "from"), sp1(sp, "to"));
  await connectDB();
  const match = { createdAt: { $gte: range.start, $lte: range.end }, status: SALE_STATUSES };
  const [campaigns, totals, couponUse, coupons] = await Promise.all([
    buildReport("campaigns", range.start, range.end),
    Order.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          promoOrders: { $sum: { $cond: [{ $or: [{ $gt: ["$productDiscount", 0] }, { $gt: ["$cartDiscount", 0] }] }, 1, 0] } },
          promoRevenue: { $sum: { $cond: [{ $or: [{ $gt: ["$productDiscount", 0] }, { $gt: ["$cartDiscount", 0] }] }, "$total", 0] } },
          discount: { $sum: { $add: ["$productDiscount", "$cartDiscount", "$couponDiscount"] } },
          couponOrders: { $sum: { $cond: [{ $gt: ["$couponDiscount", 0] }, 1, 0] } },
        },
      },
    ]),
    Order.aggregate([{ $match: { ...match, "coupon.code": { $ne: null } } }, { $group: { _id: "$coupon.code", uses: { $sum: 1 }, discount: { $sum: "$couponDiscount" }, revenue: { $sum: "$total" } } }, { $sort: { uses: -1 } }, { $limit: 10 }]),
    Coupon.countDocuments({ isActive: true }),
  ]);
  const t = totals[0] ?? { orders: 0, promoOrders: 0, promoRevenue: 0, discount: 0, couponOrders: 0 };
  const share = t.orders ? Math.round((t.promoOrders / t.orders) * 100) : 0;
  const exportQs = new URLSearchParams({ kind: "campaigns", range: range.preset, ...(sp1(sp, "from") ? { from: sp1(sp, "from")! } : {}), ...(sp1(sp, "to") ? { to: sp1(sp, "to")! } : {}) }).toString();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Promotion Analytics"
        description={range.label}
        actions={
          <>
            <RangeFilter action={`${base}/promotions/analytics`} preset={range.preset} from={sp1(sp, "from")} to={sp1(sp, "to")} />
            {hasPermission(staff, "reports", "export") && <LinkButton variant="outline" href={`/api/admin/export/report?${exportQs}`}>Export</LinkButton>}
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Campaign revenue" value={formatNPR(t.promoRevenue)} icon={DollarSign} tone="green" hint={`${t.promoOrders} orders`} />
        <StatCard label="Total discounts provided" value={formatNPR(t.discount)} icon={Percent} tone="orange" />
        <StatCard label="Orders using an offer" value={`${share}%`} icon={Target} hint="Share of all orders (conversion proxy)" />
        <StatCard label="Coupon redemptions" value={t.couponOrders} icon={Ticket} tone="violet" hint={`${coupons} active coupons`} />
      </div>
      <Card title="Most successful promotions" description="Ranked by revenue">
        <DataTable rows={campaigns.rows} rowKey={(r) => String(r.name)} columns={campaigns.columns.map((c) => ({ header: c.header, cell: (r: Record<string, unknown>) => (["revenue", "discount"].includes(c.key) ? formatNPR(Number(r[c.key] ?? 0)) : String(r[c.key] ?? "")) }))} empty="No campaign sales in this period." />
        <p className="mt-2 text-xs text-muted-foreground">{campaigns.notes?.join(" ")} Visit-to-order conversion requires a web analytics tool; this page shows order-based conversion.</p>
      </Card>
      <Card title="Top coupons">
        <DataTable
          rows={couponUse}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Code", cell: (r) => <b>{r._id}</b> },
            { header: "Uses", cell: (r) => r.uses },
            { header: "Discount", cell: (r) => formatNPR(r.discount) },
            { header: "Revenue", cell: (r) => formatNPR(r.revenue) },
          ]}
          empty="No coupons used in this period."
        />
      </Card>
    </div>
  );
}
