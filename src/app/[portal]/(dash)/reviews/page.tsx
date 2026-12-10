import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Review } from "@/models/catalog";
import { formatDate } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge, Stars } from "@/components/shared/misc";
import { ActionButton } from "@/components/shared/confirm-action";
import { moderateReviewAction, deleteReviewAction, toggleReviewHomepageAction } from "@/actions/admin/catalog";

export const metadata = { title: "Reviews" };

export default async function ReviewsPage({ params, searchParams }: PageProps<"/[portal]/reviews">) {
  const { base, staff } = await dashPage(params, "reviews");
  const sp = await searchParams;
  const status = sp1(sp, "status") ?? "pending";
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = status === "all" ? {} : { status };
  const [rows, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).populate<{ user: { name: string; email: string } | null }>("user", "name email").populate<{ product: { name: string; slug: string } | null }>("product", "name slug").lean(),
    Review.countDocuments(filter),
  ]);
  return (
    <div>
      <PageHeader title="Customer Reviews" description="Approve reviews before they appear on product pages." />
      <FilterBar action={`${base}/reviews`} selects={[{ name: "status", label: "Status", value: status, options: ["pending", "approved", "rejected", "all"].map((s) => ({ value: s, label: s })) }]} />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Product", cell: (r) => <a href={`/products/${r.product?.slug}`} target="_blank" className="text-sm font-medium text-navy hover:text-brand">{r.product?.name}</a> },
          { header: "Review", cell: (r) => <div className="max-w-md"><Stars value={r.rating} /><p className="text-sm font-medium">{r.title}</p><p className="text-xs text-muted-foreground">{r.comment}</p></div> },
          { header: "Customer", cell: (r) => <span className="text-xs">{r.user?.name}{r.verifiedPurchase && <span className="block text-emerald-600">Verified purchase</span>}</span> },
          { header: "Date", cell: (r) => <span className="text-xs">{formatDate(r.createdAt)}</span> },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          {
            header: "",
            cell: (r) => (
              <div className="flex flex-wrap justify-end gap-1.5">
                {r.status !== "approved" && hasPermission(staff, "reviews", "approve") && <ActionButton size="xs" action={moderateReviewAction.bind(null, String(r._id), "approved")}>Approve</ActionButton>}
                {r.status !== "rejected" && hasPermission(staff, "reviews", "reject") && <ActionButton size="xs" action={moderateReviewAction.bind(null, String(r._id), "rejected")}>Reject</ActionButton>}
                {r.status === "approved" && hasPermission(staff, "reviews", "approve") && (
                  <ActionButton size="xs" variant="ghost" action={toggleReviewHomepageAction.bind(null, String(r._id), !r.showOnHomepage)}>{r.showOnHomepage ? "Hide from home" : "Feature on home"}</ActionButton>
                )}
                {hasPermission(staff, "reviews", "delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteReviewAction.bind(null, String(r._id))} confirm="Delete review?" destructive confirmLabel="Delete">Delete</ActionButton>}
              </div>
            ),
          },
        ]}
        empty="No reviews here."
      />
      <ListPagination page={page} total={total} perPage={20} base={`${base}/reviews`} sp={sp} />
    </div>
  );
}
