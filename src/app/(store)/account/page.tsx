import type { Metadata } from "next";
import Link from "next/link";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { Order } from "@/models/order";
import { Wishlist } from "@/models/customer";
import { requireCustomerPage } from "@/lib/auth/guards";
import { ProfileForm } from "@/components/store/account-forms";
import { formatNPR, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/shared/misc";

export const metadata: Metadata = { title: "My Account" };

export default async function AccountPage() {
  const me = await requireCustomerPage();
  await connectDB();
  const [user, orders, orderCount, wl] = await Promise.all([
    User.findById(me.id).lean(),
    Order.find({ user: me.id }).sort({ createdAt: -1 }).limit(3).lean(),
    Order.countDocuments({ user: me.id }),
    Wishlist.findOne({ user: me.id }).lean(),
  ]);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Orders", orderCount, "/account/orders"],
          ["Wishlist", wl?.products.length ?? 0, "/account/wishlist"],
          ["Member since", formatDate(user?.createdAt), "/account"],
        ].map(([l, v, h]) => (
          <Link key={String(l)} href={String(h)} className="rounded-2xl bg-white p-5 ring-1 ring-navy/8 hover:ring-brand">
            <p className="text-sm text-muted-foreground">{l}</p>
            <p className="mt-1 text-2xl font-bold text-navy">{v}</p>
          </Link>
        ))}
      </div>
      <section className="rounded-2xl bg-white p-6 ring-1 ring-navy/8">
        <h1 className="mb-4 text-xl font-bold text-navy">Profile</h1>
        <ProfileForm name={user?.name ?? ""} email={user?.email ?? ""} phone={user?.phone ?? ""} marketingConsent={!!user?.marketingConsent} />
      </section>
      {orders.length > 0 && (
        <section className="rounded-2xl bg-white p-6 ring-1 ring-navy/8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-navy">Recent orders</h2>
            <Link href="/account/orders" className="text-sm text-brand">View all</Link>
          </div>
          <ul className="divide-y">
            {orders.map((o) => (
              <li key={String(o._id)}>
                <Link href={`/account/orders/${o._id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-brand">
                  <span className="font-semibold">{o.orderNumber}</span>
                  <span className="text-muted-foreground">{formatDate(o.createdAt)}</span>
                  <StatusBadge status={o.status} />
                  <span className="font-semibold">{formatNPR(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
