import { dashPage } from "@/lib/portal";
import { connectDB } from "@/lib/db";
import { Role } from "@/models/user";
import { PageHeader } from "@/components/dashboard/ui";
import { AdminForm } from "@/components/dashboard/security-forms";

export const metadata = { title: "Create admin" };

export default async function NewAdminPage({ params }: PageProps<"/[portal]/admins/new">) {
  const { base, staff } = await dashPage(params, "admins", "create");
  await connectDB();
  const roles = await Role.find().sort({ name: 1 }).lean();
  return (
    <div>
      <PageHeader title="Create admin" back={{ href: `${base}/admins`, label: "Admin accounts" }} />
      <AdminForm
        roles={roles.map((r) => ({ id: String(r._id), name: r.name, permissions: r.permissions }))}
        grantable={staff.isSuperAdmin ? null : [...staff.permissions]}
      />
    </div>
  );
}
