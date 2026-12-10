import Link from "next/link";
import { Plus } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { FlashSale } from "@/models/marketing";
import { formatDate } from "@/lib/format";
import { campaignState } from "@/lib/offers";
import { PageHeader, DataTable, LinkButton } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";

export const metadata = { title: "Flash Sales" };

export default async function FlashSalesPage({ params }: PageProps<"/[portal]/flash-sales">) {
  const { base, staff } = await dashPage(params, "flash_sales");
  await connectDB();
  const rows = await FlashSale.find().sort({ startsAt: -1 }).limit(100).populate<{ createdBy: { name: string } | null }>("createdBy", "name").lean();
  return (
    <div>
      <PageHeader
        title="Flash Sales"
        description="Limited-quantity deals with countdown timers. They switch on and off automatically at the scheduled times."
        actions={hasPermission(staff, "flash_sales", "create") && <LinkButton href={`${base}/flash-sales/new`}><Plus className="size-4" /> New flash sale</LinkButton>}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Flash sale", cell: (r) => <Link href={`${base}/flash-sales/${r._id}`} className="font-medium text-navy hover:text-brand">{r.name}</Link> },
          { header: "Schedule", cell: (r) => <span className="text-xs">{formatDate(r.startsAt, true)} → {formatDate(r.endsAt, true)}</span> },
          { header: "Products", cell: (r) => r.items.length },
          { header: "Sold / limit", cell: (r) => `${r.items.reduce((s, i) => s + (i.quantityLimit - i.remaining), 0)} / ${r.items.reduce((s, i) => s + i.quantityLimit, 0)}` },
          { header: "State", cell: (r) => <StatusBadge status={campaignState(r)} /> },
          { header: "By", cell: (r) => <span className="text-xs">{r.createdBy?.name}</span> },
        ]}
        empty="No flash sales yet."
      />
    </div>
  );
}
