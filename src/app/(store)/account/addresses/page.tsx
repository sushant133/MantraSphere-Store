import type { Metadata } from "next";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Address } from "@/models/customer";
import { requireCustomerPage } from "@/lib/auth/guards";
import { AddressForm } from "@/components/store/account-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { deleteAddressAction } from "@/actions/store";
import Link from "next/link";

export const metadata: Metadata = { title: "Address Book" };

export default async function AddressesPage({ searchParams }: PageProps<"/account/addresses">) {
  const me = await requireCustomerPage("/account/addresses");
  const { edit } = await searchParams;
  await connectDB();
  const list = await Address.find({ user: me.id }).sort({ isDefault: -1, updatedAt: -1 }).lean();
  const editing = typeof edit === "string" && mongoose.isValidObjectId(edit) ? list.find((a) => String(a._id) === edit) : null;
  const showForm = edit === "new" || editing;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-navy">Address Book</h1>
        {!showForm && <Link href="/account/addresses?edit=new" className="rounded-full bg-navy px-4 py-2 text-sm text-white">Add address</Link>}
      </div>
      {showForm && (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
          <h2 className="mb-4 font-semibold text-navy">{editing ? "Edit address" : "New address"}</h2>
          <AddressForm initial={editing ? JSON.parse(JSON.stringify({ id: String(editing._id), label: editing.label, isDefault: editing.isDefault, address: editing.address })) : undefined} />
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {list.map((a) => (
          <div key={String(a._id)} className="rounded-2xl bg-white p-5 text-sm ring-1 ring-navy/8">
            <div className="mb-2 flex items-center gap-2">
              <span className="font-semibold text-navy">{a.label}</span>
              {a.isDefault && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand">Default</span>}
            </div>
            <p>{a.address.fullName} · {a.address.phone}</p>
            <p className="text-muted-foreground">{a.address.street}, Ward {a.address.ward}, {a.address.municipality}, {a.address.district}, {a.address.province}</p>
            <div className="mt-3 flex gap-2">
              <Link href={`/account/addresses?edit=${a._id}`} className="rounded-lg px-3 py-1.5 text-xs ring-1 ring-navy/20">Edit</Link>
              <ActionButton action={deleteAddressAction.bind(null, String(a._id))} confirm="Delete this address?" destructive confirmLabel="Delete" size="xs">
                Delete
              </ActionButton>
            </div>
          </div>
        ))}
      </div>
      {!list.length && !showForm && <p className="text-sm text-muted-foreground">You have no saved addresses yet.</p>}
    </div>
  );
}
