import Link from "next/link";
import { Plus } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { User, Role } from "@/models/user";
import { escapeRegex, formatDate } from "@/lib/format";
import { PageHeader, DataTable, FilterBar, LinkButton, ListPagination, sp1, pageNum } from "@/components/dashboard/ui";
import { StatusBadge } from "@/components/shared/misc";

export const metadata = { title: "Admin Accounts" };

export default async function AdminsPage({ params, searchParams }: PageProps<"/[portal]/admins">) {
  const { base, staff } = await dashPage(params, "admins");
  const sp = await searchParams;
  const q = sp1(sp, "q");
  const status = sp1(sp, "status");
  const role = sp1(sp, "role");
  const page = pageNum(sp);
  await connectDB();
  const filter: Record<string, unknown> = { kind: { $in: ["admin", "super_admin"] } };
  if (q) filter.$or = ["name", "email", "username", "phone"].map((f) => ({ [f]: new RegExp(escapeRegex(q), "i") }));
  if (status) filter.status = status;
  if (role && /^[a-f0-9]{24}$/.test(role)) filter.role = role;
  const [rows, total, roles] = await Promise.all([
    User.find(filter).sort({ kind: -1, createdAt: -1 }).skip((page - 1) * 20).limit(20).populate<{ role: { name: string } | null }>("role", "name").lean(),
    User.countDocuments(filter),
    Role.find().select("name").lean(),
  ]);
  return (
    <div>
      <PageHeader
        title="Admin Accounts"
        description="Create admins, assign roles and individual permissions, and control account status."
        actions={hasPermission(staff, "admins", "create") && <LinkButton href={`${base}/admins/new`}><Plus className="size-4" /> Create admin</LinkButton>}
      />
      <FilterBar
        action={`${base}/admins`}
        q={q}
        placeholder="Search name, email, username…"
        selects={[
          { name: "status", label: "Status", value: status, options: ["active", "inactive", "suspended"].map((s) => ({ value: s, label: s })) },
          { name: "role", label: "Role", value: role, options: roles.map((r) => ({ value: String(r._id), label: r.name })) },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(r) => String(r._id)}
        columns={[
          {
            header: "Admin",
            cell: (r) => (
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-navy text-sm font-semibold text-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {r.avatar ? <img src={r.avatar} alt="" className="size-full object-cover" /> : r.name.charAt(0)}
                </span>
                <div>
                  {r.kind === "super_admin" ? (
                    <span className="font-medium text-navy">{r.name}</span>
                  ) : (
                    <Link href={`${base}/admins/${r._id}`} className="font-medium text-navy hover:text-brand">{r.name}</Link>
                  )}
                  <p className="text-xs text-muted-foreground">{r.email} · @{r.username}</p>
                </div>
              </div>
            ),
          },
          { header: "Role", cell: (r) => (r.kind === "super_admin" ? <span className="font-semibold text-brand">Super Admin</span> : r.role?.name ?? <span className="text-muted-foreground">Custom</span>) },
          { header: "Extra permissions", cell: (r) => (r.kind === "super_admin" ? "All" : r.permissions.length) },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          { header: "Last login", cell: (r) => <span className="text-xs">{formatDate(r.lastLoginAt, true)}</span> },
          { header: "Created", cell: (r) => <span className="text-xs">{formatDate(r.createdAt)}</span> },
        ]}
      />
      <ListPagination page={page} total={total} perPage={20} base={`${base}/admins`} sp={sp} />
    </div>
  );
}
