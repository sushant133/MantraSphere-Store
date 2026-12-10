import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/system";
import { requireCustomerPage } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { EmptyState } from "@/components/shared/misc";

export const metadata: Metadata = { title: "Notifications" };

export default async function CustomerNotificationsPage() {
  const me = await requireCustomerPage("/account/notifications");
  await connectDB();
  const list = await Notification.find({ audience: "customer", user: me.id }).sort({ createdAt: -1 }).limit(50).lean();
  // Mark as read on view.
  await Notification.updateMany({ audience: "customer", user: me.id, readBy: { $ne: me.id } }, { $addToSet: { readBy: me.id } });
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-navy">Notifications</h1>
      {!list.length ? (
        <EmptyState icon={Bell} title="You're all caught up" />
      ) : (
        <ul className="divide-y rounded-2xl bg-white ring-1 ring-navy/8">
          {list.map((n) => {
            const unread = !n.readBy?.some((x) => String(x) === me.id);
            const body = (
              <div className="flex gap-3 p-4">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${unread ? "bg-brand" : "bg-transparent"}`} />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-navy">{n.title}</p>
                  {n.message && <p className="text-sm text-muted-foreground">{n.message}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{formatDate(n.createdAt, true)}</p>
                </div>
              </div>
            );
            return <li key={String(n._id)}>{n.link ? <Link href={n.link} className="block hover:bg-surface">{body}</Link> : body}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
