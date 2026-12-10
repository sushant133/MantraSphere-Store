import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { User, Role, LoginEvent } from "@/models/user";
import { AuditLog } from "@/models/system";
import { formatDate } from "@/lib/format";
import { PageHeader, Card, DataTable } from "@/components/dashboard/ui";
import { AdminForm } from "@/components/dashboard/security-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { setAdminStatusAction, deleteAdminAction } from "@/actions/admin/security";

export const metadata = { title: "Admin details" };

export default async function AdminDetailPage({ params }: PageProps<"/[portal]/admins/[id]">) {
  const { base, staff } = await dashPage(params, "admins");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const admin = await User.findOne({ _id: id, kind: "admin" }).lean();
  if (!admin) notFound();
  const [roles, logins, activity] = await Promise.all([
    Role.find().sort({ name: 1 }).lean(),
    LoginEvent.find({ user: id }).sort({ createdAt: -1 }).limit(15).lean(),
    AuditLog.find({ actor: id }).sort({ createdAt: -1 }).limit(15).lean(),
  ]);
  const canEdit = hasPermission(staff, "admins", "edit") && staff.id !== id;
  return (
    <div className="space-y-6">
      <PageHeader
        title={admin.name}
        description={`${admin.email} · created ${formatDate(admin.createdAt)} · last login ${formatDate(admin.lastLoginAt, true)}`}
        back={{ href: `${base}/admins`, label: "Admin accounts" }}
        actions={
          <>
            <StatusBadge status={admin.status} />
            {canEdit && admin.status !== "active" && <ActionButton action={setAdminStatusAction.bind(null, id, "active")}>Activate</ActionButton>}
            {canEdit && admin.status === "active" && (
              <>
                <ActionButton action={setAdminStatusAction.bind(null, id, "inactive")} confirm="Deactivate this admin?" description="They will be signed out immediately.">Deactivate</ActionButton>
                <ActionButton action={setAdminStatusAction.bind(null, id, "suspended")} confirm="Suspend this admin?" description="They will be signed out and blocked from signing in." destructive>Suspend</ActionButton>
              </>
            )}
            {hasPermission(staff, "admins", "delete") && staff.id !== id && (
              <ActionButton action={deleteAdminAction.bind(null, id)} confirm={`Delete ${admin.name}?`} description="This permanently removes the account. Audit logs are kept." destructive variant="destructive" confirmLabel="Delete">
                Delete
              </ActionButton>
            )}
          </>
        }
      />
      {canEdit ? (
        <AdminForm
          initial={{ id, name: admin.name, email: admin.email, phone: admin.phone ?? "", username: admin.username ?? "", avatar: admin.avatar ?? "", role: admin.role ? String(admin.role) : "", permissions: admin.permissions, status: admin.status }}
          roles={roles.map((r) => ({ id: String(r._id), name: r.name, permissions: r.permissions }))}
          grantable={staff.isSuperAdmin ? null : [...staff.permissions]}
        />
      ) : (
        <Card title="Permissions">
          <p className="text-sm text-muted-foreground">{staff.id === id ? "You cannot change your own permissions." : "You can view but not edit this admin."}</p>
          <p className="mt-2 text-sm">{admin.permissions.join(", ") || "No individual permissions"}</p>
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Login history">
          <DataTable
            rows={logins}
            rowKey={(r) => String(r._id)}
            columns={[
              { header: "When", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
              { header: "Event", cell: (r) => <StatusBadge status={r.event === "failed" ? "failed" : r.event === "logout" ? "inactive" : "active"} /> },
              { header: "IP", cell: (r) => <span className="font-mono text-xs">{r.ip}</span> },
              { header: "Detail", cell: (r) => <span className="text-xs text-muted-foreground">{r.reason ?? r.userAgent?.slice(0, 40)}</span> },
            ]}
            empty="No sign-ins recorded."
          />
        </Card>
        <Card title="Activity log">
          <DataTable
            rows={activity}
            rowKey={(r) => String(r._id)}
            columns={[
              { header: "When", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
              { header: "Action", cell: (r) => `${r.action} · ${r.module}` },
              { header: "Summary", cell: (r) => <span className="text-xs">{r.summary}</span> },
            ]}
            empty="No activity yet."
          />
        </Card>
      </div>
    </div>
  );
}
