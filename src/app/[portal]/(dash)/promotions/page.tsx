import Link from "next/link";
import { Plus } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { PROMOTION_KINDS, PROMOTION_MODULE, PROMOTION_MODULES, hasPermission, promotionKinds } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Promotion } from "@/models/marketing";
import { escapeRegex, formatDate } from "@/lib/format";
import { campaignState, offerHeadline } from "@/lib/offers";
import { PageHeader, DataTable, FilterBar, LinkButton, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";
import { ActionButton } from "@/components/shared/confirm-action";
import { approvePromotionAction, rejectPromotionAction } from "@/actions/admin/marketing";

export const metadata = { title: "Promotions" };

const KIND_LABEL = { festival: "Festival Offers", special: "Special Sales", discount_campaign: "Discount Campaigns" };

export default async function PromotionsPage({ params, searchParams }: PageProps<"/[portal]/promotions">) {
  const sp = await searchParams;
  const kind = PROMOTION_KINDS.find((k) => k === sp1(sp, "kind"));
  const { base, staff } = await dashPage(params, kind ? PROMOTION_MODULE[kind] : PROMOTION_MODULES);
  const viewable = promotionKinds(staff, "view");
  const creatable = promotionKinds(staff, "create").filter((k) => !kind || k === kind);
  const q = sp1(sp, "q");
  const state = sp1(sp, "state");
  const page = pageNum(sp);
  await connectDB();
  const now = new Date();
  const ofKind = { kind: kind ?? { $in: viewable } };
  const filter: Record<string, unknown> = { ...ofKind };
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), "i") }, { festivalName: new RegExp(escapeRegex(q), "i") }];
  if (state === "pending") filter.approvalStatus = "pending";
  if (state === "live") Object.assign(filter, { approvalStatus: "approved", isPublished: true, startsAt: { $lte: now }, endsAt: { $gt: now } });
  if (state === "scheduled") Object.assign(filter, { approvalStatus: "approved", isPublished: true, startsAt: { $gt: now } });
  if (state === "expired") filter.endsAt = { $lte: now };
  if (state === "draft") filter.approvalStatus = "draft";
  if (state === "rejected") filter.approvalStatus = "rejected";
  const [rows, total, pendingCount] = await Promise.all([
    Promotion.find(filter).sort({ approvalStatus: 1, startsAt: -1 }).skip((page - 1) * 20).limit(20).populate<{ createdBy: { _id: unknown; name: string } | null }>("createdBy", "name").lean(),
    Promotion.countDocuments(filter),
    Promotion.countDocuments({ approvalStatus: "pending", ...ofKind }),
  ]);
  return (
    <div>
      <PageHeader
        title={kind ? KIND_LABEL[kind] : "All Promotions"}
        description="Festival offers, special sales and discount campaigns. Campaigns activate and expire automatically on schedule."
        actions={
          <>
            {pendingCount > 0 && <Link href={`${base}/promotions?state=pending${kind ? `&kind=${kind}` : ""}`} className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-800">{pendingCount} awaiting approval</Link>}
            {creatable.length > 0 && <LinkButton href={`${base}/promotions/new${kind ? `?kind=${kind}` : ""}`}><Plus className="size-4" /> New campaign</LinkButton>}
          </>
        }
      />
      <FilterBar
        action={`${base}/promotions`}
        q={q}
        placeholder="Search campaign or festival…"
        selects={[
          { name: "kind", label: "Type", value: kind, options: viewable.map((k) => ({ value: k, label: KIND_LABEL[k] })) },
          { name: "state", label: "State", value: state, options: ["live", "scheduled", "pending", "draft", "rejected", "expired"].map((s) => ({ value: s, label: s })) },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Campaign", cell: (r) => <><Link href={`${base}/promotions/${r._id}`} className="font-medium text-navy hover:text-brand">{r.name}</Link><p className="text-xs text-muted-foreground">{KIND_LABEL[r.kind]}{r.festivalName ? ` · ${r.festivalName}` : ""}</p></> },
          { header: "Offer", cell: (r) => <span className="text-sm">{offerHeadline(r)}{r.couponCode ? <span className="block text-xs text-muted-foreground">Code {r.couponCode}</span> : null}</span> },
          { header: "Schedule", cell: (r) => <span className="text-xs">{formatDate(r.startsAt, true)}<br />→ {formatDate(r.endsAt, true)}</span> },
          { header: "Priority", cell: (r) => r.priority },
          { header: "State", cell: (r) => <StatusBadge status={campaignState(r, now)} /> },
          { header: "By", cell: (r) => <span className="text-xs">{r.createdBy?.name}</span> },
          {
            header: "",
            cell: (r) =>
              r.approvalStatus === "pending" && hasPermission(staff, PROMOTION_MODULE[r.kind], "approve") && (staff.isSuperAdmin || String(r.createdBy?._id ?? "") !== staff.id) ? (
                <div className="flex justify-end gap-1.5">
                  <ActionButton size="xs" action={approvePromotionAction.bind(null, String(r._id))}>Approve</ActionButton>
                  {hasPermission(staff, PROMOTION_MODULE[r.kind], "reject") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={rejectPromotionAction.bind(null, String(r._id))} confirm="Reject this campaign?" withReason reasonLabel="Reason (sent to creator)" destructive confirmLabel="Reject">Reject</ActionButton>}
                </div>
              ) : null,
          },
        ]}
        empty="No campaigns found."
      />
      <ListPagination page={page} total={total} perPage={20} base={`${base}/promotions`} sp={sp} />
    </div>
  );
}
