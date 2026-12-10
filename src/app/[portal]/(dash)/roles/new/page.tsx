import { dashPage } from "@/lib/portal";
import { PageHeader } from "@/components/dashboard/ui";
import { RoleForm } from "@/components/dashboard/security-forms";

export const metadata = { title: "Create role" };

export default async function NewRolePage({ params }: PageProps<"/[portal]/roles/new">) {
  const { base, staff } = await dashPage(params, "roles", "create");
  return (
    <div>
      <PageHeader title="Create role" back={{ href: `${base}/roles`, label: "Roles" }} />
      <RoleForm grantable={staff.isSuperAdmin ? null : [...staff.permissions]} />
    </div>
  );
}
