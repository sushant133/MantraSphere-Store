import Link from "next/link";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/system";
import { staffNotificationFilter } from "@/services/staff-notifications";
import { formatDate } from "@/lib/format";
import { PageHeader, ListPagination, pageNum } from "@/components/dashboard/ui";
import { ActionButton } from "@/components/shared/confirm-action";
import { EmptyState } from "@/components/shared/misc";
import { markAllNotificationsReadAction } from "@/actions/admin/content";
import { Bell } from "lucide-react";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({ params, searchParams }: PageProps<"/[portal]/notifications">) {
  const { base, staff } = await dashPage(params, "notifications");
  const sp = await searchParams;
  const page = pageNum(sp);
  await connectDB();
  const filter = staffNotificationFilter(staff);
  const me = new mongoose.Types.ObjectId(staff.id);
  const [rows, total] = await Promise.all([Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 30).limit(30).lean(), Notification.countDocuments(filter)]);
  return (
    <div>
      <PageHeader title="Notifications" description="New orders, payments, low stock, returns, approvals and campaign start/expiry — filtered to the modules you can access." actions={<ActionButton action={markAllNotificationsReadAction}>Mark all as read</ActionButton>} />
      {!rows.length ? (
        <EmptyState icon={Bell} title="No notifications yet" />
      ) : (
        <ul className="divide-y rounded-xl border bg-white">
          {rows.map((n) => {
            const unread = !n.readBy?.some((x) => x.equals(me));
            return (
              <li key={String(n._id)}>
                <Link href={n.link ? `${base}${n.link}` : "#"} className="flex gap-3 p-4 hover:bg-surface">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${unread ? "bg-brand" : "bg-transparent"}`} />
                  <div className="flex-1">
                    <p className={`text-sm ${unread ? "font-semibold text-navy" : ""}`}>{n.title}</p>
                    {n.message && <p className="text-xs text-muted-foreground">{n.message}</p>}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDate(n.createdAt, true)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <ListPagination page={page} total={total} perPage={30} base={`${base}/notifications`} sp={sp} />
    </div>
  );
}
