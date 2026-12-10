import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { PROMOTION_MODULE, PROMOTION_MODULES, hasPermission, promotionKinds } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Promotion } from "@/models/marketing";
import { Order } from "@/models/order";
import { categoryOptions, brandOptions, productOptions } from "@/services/admin-options";
import { getSettings } from "@/services/settings";
import { campaignState } from "@/lib/offers";
import { formatDate, formatNPR, toLocalDateTimeInput } from "@/lib/format";
import { PageHeader, StatCard } from "@/components/dashboard/ui";
import { PromotionForm } from "@/components/dashboard/marketing-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { approvePromotionAction, rejectPromotionAction, setPromotionPublishedAction, deletePromotionAction } from "@/actions/admin/marketing";
import { ShoppingBag, DollarSign, Percent, Package } from "lucide-react";
import { SALE_STATUSES } from "@/services/analytics";

export const metadata = { title: "Campaign" };

export default async function PromotionDetailPage({ params }: PageProps<"/[portal]/promotions/[id]">) {
  const { base, staff } = await dashPage(params, PROMOTION_MODULES);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const p = await Promotion.findById(id).populate<{ createdBy: { _id: unknown; name: string } | null }>("createdBy", "name").populate<{ approvedBy: { name: string } | null }>("approvedBy", "name").lean();
  if (!p) notFound();
  const mod = PROMOTION_MODULE[p.kind];
  await dashPage(params, mod);
  const oid = new mongoose.Types.ObjectId(id);
  const [products, categories, brands, settings, perf] = await Promise.all([
    productOptions(),
    categoryOptions(),
    brandOptions(),
    getSettings(),
    Order.aggregate([
      { $match: { status: SALE_STATUSES, $or: [{ "items.promotion": oid }, { "appliedPromotions.promotion": oid }] } },
      {
        $project: {
          total: 1,
          units: { $sum: { $map: { input: { $filter: { input: "$items", cond: { $eq: ["$$this.promotion", oid] } } }, in: "$$this.quantity" } } },
          disc: {
            $add: [
              { $sum: { $map: { input: { $filter: { input: "$items", cond: { $eq: ["$$this.promotion", oid] } } }, in: { $multiply: [{ $subtract: ["$$this.unitPrice", "$$this.finalUnitPrice"] }, "$$this.quantity"] } } } },
              { $sum: { $map: { input: { $filter: { input: "$appliedPromotions", cond: { $and: [{ $eq: ["$$this.promotion", oid] }] } } }, in: { $cond: [{ $gt: [{ $size: { $filter: { input: "$items", as: "i", cond: { $eq: ["$$i.promotion", oid] } } } }, 0] }, 0, "$$this.amount"] } } } },
            ],
          },
        },
      },
      { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: "$total" }, units: { $sum: "$units" }, discount: { $sum: "$disc" } } },
    ]),
  ]);
  const st = campaignState(p);
  const canEdit = hasPermission(staff, mod, "edit");
  const own = p.createdBy && String(p.createdBy._id) === staff.id;
  const canDecide = p.approvalStatus === "pending" && (staff.isSuperAdmin || !own);
  const m = perf[0] ?? { orders: 0, revenue: 0, units: 0, discount: 0 };
  const ids = (a: unknown[] | undefined) => (a ?? []).map(String);
  return (
    <div className="space-y-6">
      <PageHeader
        title={p.name}
        description={`Created by ${p.createdBy?.name ?? "—"}${p.approvedBy ? ` · approved by ${p.approvedBy.name} on ${formatDate(p.approvedAt, true)}` : ""}`}
        back={{ href: `${base}/promotions`, label: "Promotions" }}
        actions={
          <>
            <StatusBadge status={st} />
            {canDecide && hasPermission(staff, mod, "approve") && <ActionButton action={approvePromotionAction.bind(null, id)}>Approve</ActionButton>}
            {canDecide && hasPermission(staff, mod, "reject") && <ActionButton action={rejectPromotionAction.bind(null, id)} confirm="Reject this campaign?" withReason destructive confirmLabel="Reject">Reject</ActionButton>}
            {p.approvalStatus === "approved" && !p.isPublished && hasPermission(staff, mod, "publish") && <ActionButton action={setPromotionPublishedAction.bind(null, id, true)}>Publish</ActionButton>}
            {p.approvalStatus === "approved" && p.isPublished && hasPermission(staff, mod, "unpublish") && <ActionButton action={setPromotionPublishedAction.bind(null, id, false)} confirm="Unpublish? It will disappear from the store immediately.">Unpublish</ActionButton>}
            {hasPermission(staff, mod, "delete") && <ActionButton action={deletePromotionAction.bind(null, id)} confirm="Delete this campaign?" destructive variant="destructive" confirmLabel="Delete">Delete</ActionButton>}
          </>
        }
      />
      {p.approvalStatus === "rejected" && p.rejectionReason && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Rejected: {p.rejectionReason}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orders with this offer" value={m.orders} icon={ShoppingBag} />
        <StatCard label="Revenue generated" value={formatNPR(m.revenue)} icon={DollarSign} tone="green" />
        <StatCard label="Units sold" value={m.units} icon={Package} tone="violet" />
        <StatCard label="Discount given" value={formatNPR(m.discount)} icon={Percent} tone="orange" />
      </div>
      {canEdit ? (
        <PromotionForm
          initial={{
            id,
            kind: p.kind,
            name: p.name,
            slug: p.slug,
            festivalName: p.festivalName ?? undefined,
            description: p.description ?? undefined,
            bannerImage: p.bannerImage ?? undefined,
            desktopBanner: p.desktopBanner ?? undefined,
            mobileBanner: p.mobileBanner ?? undefined,
            startsAt: toLocalDateTimeInput(p.startsAt),
            endsAt: toLocalDateTimeInput(p.endsAt),
            discountType: p.discountType,
            discountValue: p.discountValue,
            valueType: p.valueType ?? "percentage",
            scope: p.scope,
            products: ids(p.products),
            categories: ids(p.categories),
            brands: ids(p.brands),
            bundleProducts: ids(p.bundleProducts),
            minOrderAmount: p.minOrderAmount ?? undefined,
            maxDiscount: p.maxDiscount ?? undefined,
            couponCode: p.couponCode ?? undefined,
            priority: p.priority,
            showOnHomepage: p.showOnHomepage,
            showOnProductPages: p.showOnProductPages,
            showInAnnouncementBar: p.showInAnnouncementBar,
            combinableWithCoupons: p.combinableWithCoupons,
          }}
          products={products.map(({ value, label }) => ({ value, label }))}
          categories={categories}
          brands={brands}
          kinds={promotionKinds(staff, "edit")}
          publishable={promotionKinds(staff, "publish")}
          canEditBanners={hasPermission(staff, "banners", "edit")}
          approvalRequired={settings.promotions?.requireApproval !== false}
          isSuper={staff.isSuperAdmin}
        />
      ) : (
        <p className="rounded-xl border bg-white p-5 text-sm text-muted-foreground">View-only access.</p>
      )}
      {!staff.isSuperAdmin && p.approvalStatus === "approved" && settings.promotions?.requireApproval !== false && canEdit && (
        <p className="text-xs text-muted-foreground">Note: editing an approved campaign sends it back for approval and hides it until re-approved.</p>
      )}
    </div>
  );
}
