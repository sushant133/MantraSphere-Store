import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { CmsPage } from "@/models/system";
import { PageHeader } from "@/components/dashboard/ui";
import { CmsPageForm } from "@/components/dashboard/content-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { deleteCmsPageAction } from "@/actions/admin/content";

export const metadata = { title: "Edit page" };

export default async function EditCmsPage({ params }: PageProps<"/[portal]/cms/[id]">) {
  const { base, staff } = await dashPage(params, "cms");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const p = await CmsPage.findById(id).lean();
  if (!p) notFound();
  return (
    <div>
      <PageHeader
        title={p.title}
        back={{ href: `${base}/cms`, label: "CMS pages" }}
        actions={hasPermission(staff, "cms", "delete") && <ActionButton action={deleteCmsPageAction.bind(null, id)} confirm="Delete this page?" destructive variant="destructive" confirmLabel="Delete">Delete</ActionButton>}
      />
      <div className="rounded-xl border bg-white p-5">
        {hasPermission(staff, "cms", "edit") ? (
          <CmsPageForm initial={{ id, title: p.title, slug: p.slug, body: p.body ?? "", faqs: (p.faqs ?? []).map((f) => ({ question: f.question ?? "", answer: f.answer ?? "" })), isPublished: p.isPublished, seoTitle: p.seo?.title ?? "", seoDescription: p.seo?.description ?? "" }} />
        ) : (
          <p className="whitespace-pre-line text-sm">{p.body}</p>
        )}
      </div>
    </div>
  );
}
