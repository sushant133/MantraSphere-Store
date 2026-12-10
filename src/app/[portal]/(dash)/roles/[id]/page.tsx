import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Role, User } from "@/models/user";
import { PageHeader } from "@/components/dashboard/ui";
import { RoleForm } from "@/components/dashboard/security-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { deleteRoleAction, duplicateRoleAction } from "@/actions/admin/security";

export const metadata = { title: "Edit role" };

export default async function RoleDetailPage({ params }: PageProps<"/[portal]/roles/[id]">) {
  const { base, staff } = await dashPage(params, "roles");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const role = await Role.findById(id).lean();
  if (!role) notFound();
  const members = await User.find({ role: id }).select("name").lean();
  return (
    <div>
      <PageHeader
        title={role.name}
        description={`${members.length} admin(s): ${members.map((m) => m.name).join(", ") || "none"}`}
        back={{ href: `${base}/roles`, label: "Roles" }}
        actions={
          <>
            {hasPermission(staff, "roles", "create") && <ActionButton action={duplicateRoleAction.bind(null, id)}>Duplicate</ActionButton>}
            {hasPermission(staff, "roles", "delete") && (
              <ActionButton action={deleteRoleAction.bind(null, id)} confirm={`Delete role "${role.name}"?`} destructive variant="destructive" confirmLabel="Delete">
                Delete
              </ActionButton>
            )}
          </>
        }
      />
      {hasPermission(staff, "roles", "edit") ? (
        <RoleForm initial={{ id, name: role.name, description: role.description ?? "", permissions: role.permissions }} grantable={staff.isSuperAdmin ? null : [...staff.permissions]} />
      ) : (
        <p className="text-sm text-muted-foreground">{role.permissions.join(", ")}</p>
      )}
    </div>
  );
}
