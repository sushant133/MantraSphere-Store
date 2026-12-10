import { superPage } from "@/lib/portal";
import { connectDB } from "@/lib/db";
import { getAdminPermissions } from "@/lib/auth/session";
import { isProtectedDemoEmail } from "@/lib/demo";
import { User, LoginEvent } from "@/models/user";
import { AuditLog } from "@/models/system";
import { formatDate } from "@/lib/format";
import { PageHeader, Card, DataTable } from "@/components/dashboard/ui";
import { AdminForm, PermissionsForm } from "@/components/dashboard/security-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { setAdminStatusAction, deleteAdminAction } from "@/actions/admin/security";

export const metadata = { title: "Admin & Permissions" };

/** Super Admin only: the single Admin account and everything it is allowed to do. */
export default async function AdminPage({ params }: PageProps<"/[portal]/admins">) {
  await superPage(params);
  await connectDB();
  const admin = await User.findOne({ kind: "admin" }).lean();
  if (!admin) {
    return (
      <div className="max-w-4xl space-y-6">
        <PageHeader title="Admin & Permissions" description="There is no Admin yet. Create the account, then choose what it can do." />
        <Card title="Create the Admin account">
          <AdminForm />
        </Card>
      </div>
    );
  }
  const id = String(admin._id);
  const [permissions, logins, activity] = await Promise.all([
    getAdminPermissions(admin),
    LoginEvent.find({ user: id }).sort({ createdAt: -1 }).limit(10).lean(),
    AuditLog.find({ actor: id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  const locked = isProtectedDemoEmail(admin.email);
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Admin & Permissions"
        description={`${admin.name} (${admin.email}) · last signed in ${admin.lastLoginAt ? formatDate(admin.lastLoginAt, true) : "never"}`}
        actions={<StatusBadge status={admin.status} />}
      />
      <Card title="What the Admin can do">
        <p className="mb-4 text-sm text-muted-foreground">Switch an area on to let the Admin open it, then tick what else they may do there. Anything switched off is hidden and blocked.</p>
        <PermissionsForm key={id} adminId={id} initial={[...permissions]} />
      </Card>
      <Card title="Admin account">
        <AdminForm key={id} initial={{ id, name: admin.name, email: admin.email, phone: admin.phone ?? "", username: admin.username ?? "", avatar: admin.avatar ?? "" }} />
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t pt-4">
          {locked ? (
            <p className="text-sm text-muted-foreground">This is the demo admin, so its email, password and status are locked while demo mode is on.</p>
          ) : (
            <>
              {admin.status === "active" ? (
                <ActionButton action={setAdminStatusAction.bind(null, id, "suspended")} confirm="Block this Admin?" description="They are signed out immediately and cannot sign in until you unblock them." confirmLabel="Block">Block sign-in</ActionButton>
              ) : (
                <ActionButton action={setAdminStatusAction.bind(null, id, "active")}>Unblock sign-in</ActionButton>
              )}
              <ActionButton action={deleteAdminAction.bind(null, id)} confirm={`Delete ${admin.name}?`} description="This permanently removes the account. The activity history is kept." destructive variant="destructive" confirmLabel="Delete">
                Delete admin
              </ActionButton>
            </>
          )}
        </div>
      </Card>
      <Card title="Recent sign-ins">
        <DataTable
          rows={logins}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "When", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
            { header: "Event", cell: (r) => (r.event === "failed" ? "Failed attempt" : r.event === "logout" ? "Signed out" : "Signed in") },
            { header: "IP address", cell: (r) => <span className="text-xs">{r.ip}</span> },
          ]}
          empty="No sign-ins yet."
        />
      </Card>
      <Card title="Recent activity">
        <DataTable
          rows={activity}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "When", cell: (r) => <span className="text-xs">{formatDate(r.createdAt, true)}</span> },
            { header: "What happened", cell: (r) => r.summary || `${r.action} · ${r.module}` },
          ]}
          empty="No activity yet."
        />
      </Card>
    </div>
  );
}
