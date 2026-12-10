import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connectDB } from "@/lib/db";
import { Address } from "@/models/customer";
import { getCustomer } from "@/lib/auth/session";
import { buildCartView } from "@/services/cart";
import { getSettings, availablePaymentMethods } from "@/services/settings";
import { CheckoutForm } from "@/components/store/checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const customer = await getCustomer();
  const [settings, view] = await Promise.all([getSettings(), buildCartView({ who: { userId: customer?.id, email: customer?.email } })]);
  if (!view.lines.length) redirect("/cart");
  let addresses: { id: string; label: string; isDefault: boolean; address: never }[] = [];
  if (customer) {
    await connectDB();
    const docs = await Address.find({ user: customer.id }).sort({ isDefault: -1, updatedAt: -1 }).lean();
    addresses = JSON.parse(JSON.stringify(docs.map((d) => ({ id: String(d._id), label: d.label, isDefault: d.isDefault, address: d.address }))));
  }
  return (
    <div className="container-x py-6">
      <h1 className="text-2xl font-bold text-navy">Checkout</h1>
      {!customer && (
        <p className="mb-5 mt-1 text-sm text-muted-foreground">
          Checking out as a guest. <Link href="/login?next=/checkout" className="font-semibold text-brand">Log in</Link> to use saved addresses and track orders easily.
        </p>
      )}
      <div className="mt-5">
        <CheckoutForm
          initial={view}
          defaults={{ name: customer?.name, phone: customer?.phone, email: customer?.email }}
          addresses={addresses}
          methods={availablePaymentMethods(settings)}
          bankInstructions={settings.payments?.bank_transfer?.instructions}
        />
      </div>
    </div>
  );
}
