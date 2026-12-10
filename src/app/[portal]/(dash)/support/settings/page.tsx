import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { getSettings } from "@/services/settings";
import { Card, LinkButton, PageHeader } from "@/components/dashboard/ui";
import { SettingsForms } from "@/components/dashboard/content-forms";

export const metadata = { title: "Contact & Social Links" };

export default async function ContactSettingsPage({ params }: PageProps<"/[portal]/support/settings">) {
  const { staff } = await dashPage(params, "support");
  const s = await getSettings();
  const can = hasPermission(staff, "support", "manage_settings") || hasPermission(staff, "settings", "manage_settings");
  return (
    <div className="space-y-6">
      <PageHeader title="Contact & Social Links" description="How customers reach and follow the store." actions={<LinkButton variant="outline" href="/pages/contact-us">View Contact Us page</LinkButton>} />
      {can ? (
        <SettingsForms s={JSON.parse(JSON.stringify(s))} sections={["contact"]} />
      ) : (
        <Card><p className="text-sm text-muted-foreground">You can view inquiries but not change contact details. Ask the Super Admin for the “Manage Settings” permission on Customer Support.</p></Card>
      )}
    </div>
  );
}
