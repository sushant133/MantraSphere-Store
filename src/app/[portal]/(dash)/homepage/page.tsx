import Link from "next/link";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { getSettings } from "@/services/settings";
import { PageHeader, Card } from "@/components/dashboard/ui";
import { HomepageSectionsEditor } from "@/components/dashboard/content-forms";

export const metadata = { title: "Homepage Sections" };

export default async function HomepagePage({ params }: PageProps<"/[portal]/homepage">) {
  const { base, staff } = await dashPage(params, "cms");
  const s = await getSettings();
  return (
    <div className="space-y-6">
      <PageHeader title="Homepage Sections" description="Turn sections on/off, rename them, reorder them and set how many items each shows." />
      {hasPermission(staff, "cms", "manage_settings") ? (
        <HomepageSectionsEditor initial={s.homepageSections} />
      ) : (
        <Card><p className="text-sm text-muted-foreground">You can view but not change the homepage layout.</p></Card>
      )}
      <Card title="Where section content comes from">
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li><b>Hero slider</b> — published <Link className="text-brand" href={`${base}/banners`}>banners</Link> at “Homepage hero” plus live festival campaigns flagged “Display on homepage”. Default banners appear when nothing is live.</li>
          <li><b>Featured / New / Best sellers / Trending</b> — product merchandising flags on each product.</li>
          <li><b>Flash sale & Festival offers</b> — approved, published, currently-running campaigns only.</li>
          <li><b>Shop by category</b> — published top-level categories (featured first).</li>
          <li><b>Customer reviews</b> — approved reviews you feature from the Reviews page (falls back to recent 4–5★).</li>
        </ul>
      </Card>
    </div>
  );
}
