import Link from "next/link";
import { Plus } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { CmsPage } from "@/models/system";
import { formatDate } from "@/lib/format";
import { PageHeader, DataTable, LinkButton } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";

export const metadata = { title: "CMS Pages" };

export default async function CmsListPage({ params }: PageProps<"/[portal]/cms">) {
  const { base, staff } = await dashPage(params, "cms");
  await connectDB();
  const pages = await CmsPage.find().sort({ title: 1 }).lean();
  return (
    <div>
      <PageHeader title="CMS Pages" description="About Us, Contact, FAQ, Privacy Policy, Terms and Return & Refund Policy." actions={hasPermission(staff, "cms", "create") && <LinkButton href={`${base}/cms/new`}><Plus className="size-4" /> New page</LinkButton>} />
      <DataTable
        rows={pages}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Page", cell: (r) => <Link href={`${base}/cms/${r._id}`} className="font-medium text-navy hover:text-brand">{r.title}</Link> },
          { header: "URL", cell: (r) => <a href={`/pages/${r.slug}`} target="_blank" className="font-mono text-xs text-brand">/pages/{r.slug}</a> },
          { header: "FAQs", cell: (r) => r.faqs?.length ?? 0 },
          { header: "Updated", cell: (r) => <span className="text-xs">{formatDate(r.updatedAt, true)}</span> },
          { header: "Status", cell: (r) => <StatusBadge status={r.isPublished ? "published" : "draft"} /> },
        ]}
      />
    </div>
  );
}
