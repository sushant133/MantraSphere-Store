import Link from "next/link";
import { Suspense } from "react";
import { Bell, LogOut, ExternalLink } from "lucide-react";
import { asPortal } from "@/lib/portal";
import { requireStaffPage } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/permissions";
import { DASHBOARD_NAV } from "@/lib/nav";
import { DashboardSidebar, MobileSidebar } from "@/components/dashboard/sidebar";
import { staffLogoutAction } from "@/actions/auth";
import { unreadStaffCount } from "@/services/staff-notifications";

export default async function DashLayout({ children, params }: LayoutProps<"/[portal]">) {
  const portal = asPortal((await params).portal);
  const staff = await requireStaffPage(portal);
  const base = `/${portal}`;
  // Sidebar shows only modules the user can view. (Pages and actions re-check on the server.)
  const groups = DASHBOARD_NAV.map((g) => ({
    title: g.title,
    items: g.items.filter((i) => hasPermission(staff, i.module, "view")).map(({ href, label, icon }) => ({ href, label, icon })),
  })).filter((g) => g.items.length);
  const unread = await unreadStaffCount(staff);
  const portalLabel = staff.isSuperAdmin ? "Super Admin" : staff.roleName;

  return (
    <div className="flex min-h-screen">
      <Suspense>
        <DashboardSidebar base={base} groups={groups} portalLabel={portalLabel} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-white/90 px-4 backdrop-blur sm:px-6">
          <Suspense>
            <MobileSidebar base={base} groups={groups} portalLabel={portalLabel} />
          </Suspense>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/" target="_blank" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-navy hover:bg-surface sm:flex">
              <ExternalLink className="size-4" /> View store
            </Link>
            {hasPermission(staff, "notifications", "view") && (
              <Link href={`${base}/notifications`} className="relative rounded-lg p-2 text-navy hover:bg-surface" aria-label={`${unread} unread notifications`}>
                <Bell className="size-5" />
                {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
              </Link>
            )}
            <div className="flex items-center gap-2 border-l pl-3">
              <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-navy text-sm font-semibold text-white">
                {staff.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={staff.avatar} alt="" className="size-full object-cover" />
                ) : (
                  staff.name.charAt(0)
                )}
              </span>
              <div className="hidden text-sm leading-tight sm:block">
                <p className="font-medium text-navy">{staff.name}</p>
                <p className="text-xs text-muted-foreground">{portalLabel}</p>
              </div>
              <form action={staffLogoutAction}>
                <button className="rounded-lg p-2 text-muted-foreground hover:bg-rose-50 hover:text-rose-600" aria-label="Sign out" title="Sign out">
                  <LogOut className="size-4" />
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
