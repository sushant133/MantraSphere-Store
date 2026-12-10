import { dashPage } from "@/lib/portal";
import { PageHeader } from "@/components/dashboard/ui";
import { CmsPageForm } from "@/components/dashboard/content-forms";

export const metadata = { title: "New page" };

export default async function NewCmsPage({ params }: PageProps<"/[portal]/cms/new">) {
  const { base } = await dashPage(params, "cms", "create");
  return (
    <div>
      <PageHeader title="New page" back={{ href: `${base}/cms`, label: "CMS pages" }} />
      <div className="rounded-xl border bg-white p-5"><CmsPageForm /></div>
    </div>
  );
}
