import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Inquiry } from "@/models/system";
import { INQUIRY_CATEGORIES, INQUIRY_STATUSES, inquiryCategoryLabel, telUrl } from "@/lib/contact";
import { escapeRegex, formatDate } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";
import { ActionButton } from "@/components/shared/confirm-action";
import { deleteInquiryAction, setInquiryStatusAction } from "@/actions/admin/content";

export const metadata = { title: "Customer Inquiries" };
const PER_PAGE = 20;

export default async function InquiriesPage({ params, searchParams }: PageProps<"/[portal]/support">) {
  const { base, staff } = await dashPage(params, "support");
  const sp = await searchParams;
  const q = sp1(sp, "q")?.trim().slice(0, 100);
  const status = INQUIRY_STATUSES.find((s) => s === sp1(sp, "status"));
  const category = INQUIRY_CATEGORIES.find((c) => c.value === sp1(sp, "category"))?.value;
  const page = pageNum(sp);
  const rx = q ? { $regex: escapeRegex(q), $options: "i" } : null;
  const filter = {
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
    ...(rx ? { $or: [{ name: rx }, { email: rx }, { phone: rx }, { subject: rx }, { orderNumber: rx }] } : {}),
  };
  await connectDB();
  const [rows, total] = await Promise.all([
    Inquiry.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PER_PAGE).limit(PER_PAGE).lean(),
    Inquiry.countDocuments(filter),
  ]);
  const canEdit = hasPermission(staff, "support", "edit");
  const canOrders = hasPermission(staff, "orders", "view");

  return (
    <div>
      <PageHeader title="Customer Inquiries" description="Messages sent from the Contact Us page." />
      <FilterBar
        action={`${base}/support`}
        q={q}
        placeholder="Search name, email, phone, subject or order ID"
        selects={[
          { name: "status", label: "Status", value: status, options: INQUIRY_STATUSES.map((s) => ({ value: s, label: s.replace("_", " ") })) },
          { name: "category", label: "Category", value: category, options: [...INQUIRY_CATEGORIES] },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        empty={q || status || category ? "No inquiries match these filters." : "No inquiries yet."}
        columns={[
          {
            header: "Inquiry",
            className: "align-top",
            cell: (r) => (
              <div className="min-w-64 max-w-xl">
                <p className="break-words font-medium text-navy">{r.subject}</p>
                <p className="text-xs text-muted-foreground">
                  {inquiryCategoryLabel(r.category)}
                  {r.orderNumber && (canOrders ? <>, <a href={`${base}/orders?q=${encodeURIComponent(r.orderNumber)}`} className="text-brand-600 hover:underline">order {r.orderNumber}</a></> : `, order ${r.orderNumber}`)}
                </p>
                <p className="mt-2 whitespace-pre-line break-words text-sm">{r.message}</p>
              </div>
            ),
          },
          {
            header: "Customer",
            className: "align-top",
            cell: (r) => (
              <div className="space-y-0.5 text-xs">
                <p className="text-sm font-medium">{r.name}</p>
                <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Re: ${r.subject}`)}`} className="block text-brand-600 hover:underline">{r.email}</a>
                <a href={telUrl(r.phone)} className="block hover:underline">{r.phone}</a>
              </div>
            ),
          },
          { header: "Received", className: "align-top", cell: (r) => <span className="whitespace-nowrap text-xs">{formatDate(r.createdAt, true)}</span> },
          { header: "Status", className: "align-top", cell: (r) => <StatusBadge status={r.status} /> },
          {
            header: "",
            className: "align-top",
            cell: (r) => {
              const id = String(r._id);
              return (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {canEdit && r.status === "new" && <ActionButton size="xs" action={setInquiryStatusAction.bind(null, id, "in_progress")}>Start</ActionButton>}
                  {canEdit && r.status !== "resolved" && <ActionButton size="xs" action={setInquiryStatusAction.bind(null, id, "resolved")}>Resolve</ActionButton>}
                  {canEdit && r.status === "resolved" && <ActionButton size="xs" action={setInquiryStatusAction.bind(null, id, "in_progress")}>Reopen</ActionButton>}
                  {hasPermission(staff, "support", "delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteInquiryAction.bind(null, id)} confirm="Delete this inquiry?" destructive confirmLabel="Delete">Delete</ActionButton>}
                </div>
              );
            },
          },
        ]}
      />
      <ListPagination page={page} total={total} perPage={PER_PAGE} base={`${base}/support`} sp={sp} />
    </div>
  );
}
