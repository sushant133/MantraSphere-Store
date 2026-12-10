import Link from "next/link";
import { Plus } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission, ALL_PERMISSIONS } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Role, User } from "@/models/user";
import { PageHeader, DataTable, LinkButton } from "@/components/dashboard/ui";
import { ActionButton } from "@/components/shared/confirm-action";
import { duplicateRoleAction } from "@/actions/admin/security";

export const metadata = { title: "Roles & Permissions" };

export default async function RolesPage({ params }: PageProps<"/[portal]/roles">) {
  const { base, staff } = await dashPage(params, "roles");
  await connectDB();
  const [roles, counts] = await Promise.all([Role.find().sort({ name: 1 }).lean(), User.aggregate([{ $match: { role: { $ne: null } } }, { $group: { _id: "$role", n: { $sum: 1 } } }])]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n as number]));
  return (
    <div>
      <PageHeader
        title="Roles & Permissions"
        description="Create custom roles (Product Manager, Order Manager, Accountant…) and assign them to admins."
        actions={hasPermission(staff, "roles", "create") && <LinkButton href={`${base}/roles/new`}><Plus className="size-4" /> Create role</LinkButton>}
      />
      <DataTable
        rows={roles}
        rowKey={(r) => String(r._id)}
        columns={[
          { header: "Role", cell: (r) => <Link href={`${base}/roles/${r._id}`} className="font-medium text-navy hover:text-brand">{r.name}</Link> },
          { header: "Description", cell: (r) => <span className="text-xs text-muted-foreground">{r.description}</span> },
          { header: "Permissions", cell: (r) => `${r.permissions.length} / ${ALL_PERMISSIONS.length}` },
          { header: "Admins", cell: (r) => countMap.get(String(r._id)) ?? 0 },
          {
            header: "",
            className: "text-right",
            cell: (r) => hasPermission(staff, "roles", "create") && <ActionButton action={duplicateRoleAction.bind(null, String(r._id))} size="xs">Duplicate</ActionButton>,
          },
        ]}
        empty="No roles yet. Create one to group permissions."
      />
    </div>
  );
}
