import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { getSettings, gatewayCredentialStatus } from "@/services/settings";
import { PageHeader } from "@/components/dashboard/ui";
import { SettingsForms } from "@/components/dashboard/content-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ params }: PageProps<"/[portal]/settings">) {
  const { staff } = await dashPage(params, "settings");
  const s = await getSettings();
  const can = hasPermission(staff, "settings", "manage_settings");
  const sections = [
    ...(can ? ["general"] : []),
    ...(can || hasPermission(staff, "support", "manage_settings") ? ["contact"] : []),
    ...(can ? ["company", "notifications"] : []),
    ...(hasPermission(staff, "payments", "manage_settings") ? ["payments"] : []),
    ...(hasPermission(staff, "shipping", "manage_settings") ? ["shipping"] : []),
    ...(staff.isSuperAdmin ? ["promotions"] : []),
  ];
  const creds = gatewayCredentialStatus();
  return (
    <div className="space-y-6">
      <PageHeader title="Store Settings" description="Every change is recorded in the audit log." />
      <div className="flex flex-wrap gap-2 text-xs">
        {Object.entries(creds).map(([k, v]) => (
          <span key={k} className={`rounded-full px-2.5 py-1 ring-1 ${v ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"}`}>
            {k}: {v ? "configured" : "missing env credentials"}
          </span>
        ))}
      </div>
      {sections.length === 0 ? <p className="text-sm text-muted-foreground">You can view settings but not change them.</p> : <SettingsForms s={JSON.parse(JSON.stringify(s))} sections={sections} gateways={creds} />}
    </div>
  );
}
