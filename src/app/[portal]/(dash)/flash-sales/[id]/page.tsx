import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { FlashSale } from "@/models/marketing";
import { flashProductOptions } from "@/services/admin-options";
import { getSettings } from "@/services/settings";
import { campaignState } from "@/lib/offers";
import { toLocalDateTimeInput } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/ui";
import { FlashSaleForm } from "@/components/dashboard/marketing-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { approveFlashSaleAction, rejectFlashSaleAction, setFlashSalePublishedAction, deleteFlashSaleAction } from "@/actions/admin/marketing";

export const metadata = { title: "Flash sale" };

export default async function FlashSaleDetail({ params }: PageProps<"/[portal]/flash-sales/[id]">) {
  const { base, staff } = await dashPage(params, "flash_sales");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const f = await FlashSale.findById(id).lean();
  if (!f) notFound();
  const [products, settings] = await Promise.all([flashProductOptions(), getSettings()]);
  const own = String(f.createdBy) === staff.id;
  const canDecide = f.approvalStatus === "pending" && (staff.isSuperAdmin || !own);
  return (
    <div className="space-y-6">
      <PageHeader
        title={f.name}
        back={{ href: `${base}/flash-sales`, label: "Flash sales" }}
        actions={
          <>
            <StatusBadge status={campaignState(f)} />
            {canDecide && hasPermission(staff, "flash_sales", "approve") && <ActionButton action={approveFlashSaleAction.bind(null, id)}>Approve</ActionButton>}
            {canDecide && hasPermission(staff, "flash_sales", "reject") && <ActionButton action={rejectFlashSaleAction.bind(null, id)} confirm="Reject this flash sale?" withReason destructive confirmLabel="Reject">Reject</ActionButton>}
            {f.approvalStatus === "approved" && !f.isPublished && hasPermission(staff, "flash_sales", "publish") && <ActionButton action={setFlashSalePublishedAction.bind(null, id, true)}>Publish</ActionButton>}
            {f.approvalStatus === "approved" && f.isPublished && hasPermission(staff, "flash_sales", "unpublish") && <ActionButton action={setFlashSalePublishedAction.bind(null, id, false)} confirm="Stop this flash sale now?">Unpublish</ActionButton>}
            {hasPermission(staff, "flash_sales", "delete") && <ActionButton action={deleteFlashSaleAction.bind(null, id)} confirm="Delete this flash sale?" destructive variant="destructive" confirmLabel="Delete">Delete</ActionButton>}
          </>
        }
      />
      {f.approvalStatus === "rejected" && f.rejectionReason && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Rejected: {f.rejectionReason}</p>}
      {hasPermission(staff, "flash_sales", "edit") ? (
        <FlashSaleForm
          id={id}
          base={base}
          products={products}
          canPublish={hasPermission(staff, "flash_sales", "publish")}
          approvalRequired={settings.promotions?.requireApproval !== false}
          isSuper={staff.isSuperAdmin}
          initial={{
            name: f.name,
            slug: f.slug,
            description: f.description ?? "",
            banner: f.banner ?? "",
            startsAt: toLocalDateTimeInput(f.startsAt),
            endsAt: toLocalDateTimeInput(f.endsAt),
            items: f.items.map((i) => ({ product: String(i.product), salePrice: i.salePrice, quantityLimit: i.quantityLimit, perCustomerLimit: i.perCustomerLimit ?? 0, sold: i.quantityLimit - i.remaining })),
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">View-only access.</p>
      )}
    </div>
  );
}
