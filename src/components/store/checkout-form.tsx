"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, Lock, MapPin } from "lucide-react";
import { checkoutSchema, type CheckoutValues } from "@/lib/validations";
import { placeOrderAction, quoteCheckoutAction, initiatePaymentAction, type CheckoutQuote } from "@/actions/store";
import { TotalsTable } from "./order-summary";
import { ProductImage } from "@/components/shared/misc";
import { inputCls } from "@/components/shared/form";
import { formatNPR } from "@/lib/format";
import { useNepalLocations } from "./location-fields";
import { cn } from "@/lib/utils";

type SavedAddress = { id: string; label: string; isDefault: boolean; address: { fullName?: string; phone?: string; province: string; district: string; municipality: string; ward: number; street: string; landmark?: string } };
type Method = { id: CheckoutValues["paymentMethod"]; label: string; description: string };

export function CheckoutForm({
  initial,
  defaults,
  addresses,
  methods,
  bankInstructions,
}: {
  initial: CheckoutQuote;
  defaults: Partial<CheckoutValues>;
  addresses: SavedAddress[];
  methods: Method[];
  bankInstructions?: string;
}) {
  const router = useRouter();
  const [quote, setQuote] = useState(initial);
  const [quoting, startQuote] = useTransition();
  const [submitting, setSubmitting] = useState(false);
  const def = addresses.find((a) => a.isDefault) ?? addresses[0];
  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      name: def?.address.fullName ?? defaults.name ?? "",
      phone: def?.address.phone ?? defaults.phone ?? "",
      email: defaults.email ?? "",
      province: def?.address.province ?? "",
      district: def?.address.district ?? "",
      municipality: def?.address.municipality ?? "",
      ward: def?.address.ward ?? ("" as unknown as number),
      street: def?.address.street ?? "",
      landmark: def?.address.landmark ?? "",
      notes: "",
      paymentMethod: methods[0]?.id,
      couponCode: initial.couponCode ?? "",
    },
  });
  const { register, watch, setValue, formState, handleSubmit } = form;
  const province = watch("province");
  const district = watch("district");
  const municipality = watch("municipality");
  const coupon = String(watch("couponCode") ?? "");
  const payment = watch("paymentMethod");
  const loc = useNepalLocations(province, district);
  const wards = loc.municipalities.find((m) => m.name === municipality)?.wards;

  // The total shown must always match the inputs it was calculated for; until the
  // refreshed quote arrives the order button stays disabled (no stale totals).
  const inputKey = `${province}|${district}|${coupon}`;
  const [quotedFor, setQuotedFor] = useState(`||${initial.couponCode ?? ""}`);
  const stale = inputKey !== quotedFor;
  const first = useRef(true);
  useEffect(() => {
    if (first.current && !province) {
      first.current = false;
      return;
    }
    first.current = false;
    const key = inputKey;
    const t = setTimeout(
      () =>
        startQuote(async () => {
          setQuote(await quoteCheckoutAction({ province, district, couponCode: coupon ?? "", email: String(watch("email") ?? ""), phone: String(watch("phone") ?? "") }));
          setQuotedFor(key);
        }),
      300,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [province, district, coupon]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      const res = await placeOrderAction(values);
      if (!res.ok) {
        toast.error(res.message);
        if (res.fieldErrors) for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as keyof CheckoutValues, { message: v[0] });
        setSubmitting(false);
        return;
      }
      const { orderId, token, next } = res.data!;
      if (next === "pay") {
        const pay = await initiatePaymentAction(orderId, token);
        if (pay.ok && pay.data) {
          if (pay.data.kind === "redirect") {
            window.location.href = pay.data.url;
          } else {
            const f = document.createElement("form");
            f.method = "POST";
            f.action = pay.data.url;
            for (const [k, v] of Object.entries(pay.data.fields)) {
              const i = document.createElement("input");
              i.type = "hidden";
              i.name = k;
              i.value = v;
              f.appendChild(i);
            }
            document.body.appendChild(f);
            f.submit();
          }
          return;
        }
        toast.error(pay.ok ? "Could not start payment." : pay.message);
      }
      router.push(`/order/confirmation?order=${orderId}&t=${token}`);
    } catch {
      toast.error("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  });

  const err = (k: keyof CheckoutValues) => formState.errors[k]?.message as string | undefined;
  const E = ({ k }: { k: keyof CheckoutValues }) => (err(k) ? <p className="mt-1 text-xs text-destructive">{err(k)}</p> : null);

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_400px]" noValidate>
      <div className="space-y-6">
        <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
          <h2 className="mb-4 text-lg font-bold text-navy">1. Contact details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="text-sm font-medium">Full name *</label>
              <input {...register("name")} className={inputCls} autoComplete="name" />
              <E k="name" />
            </div>
            <div>
              <label className="text-sm font-medium">Phone number *</label>
              <input {...register("phone")} className={inputCls} placeholder="98XXXXXXXX" inputMode="tel" autoComplete="tel" />
              <E k="phone" />
            </div>
            <div>
              <label className="text-sm font-medium">Email {defaults.email ? "" : "(for order updates)"}</label>
              <input {...register("email")} type="email" className={inputCls} autoComplete="email" />
              <E k="email" />
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
          <h2 className="mb-4 text-lg font-bold text-navy">2. Delivery address</h2>
          {addresses.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {addresses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ring-1 ring-navy/15 hover:ring-brand"
                  onClick={() => {
                    const x = a.address;
                    if (x.fullName) setValue("name", x.fullName);
                    if (x.phone) setValue("phone", x.phone);
                    setValue("province", x.province);
                    setValue("district", x.district);
                    setValue("municipality", x.municipality);
                    setValue("ward", x.ward);
                    setValue("street", x.street);
                    setValue("landmark", x.landmark ?? "");
                  }}
                >
                  <MapPin className="size-3.5" /> {a.label}: {a.address.municipality}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Province *</label>
              <select
                {...register("province", { onChange: () => { setValue("district", ""); setValue("municipality", ""); } })}
                className={inputCls}
              >
                <option value="">Select province</option>
                {loc.provinces.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </select>
              <E k="province" />
            </div>
            <div>
              <label className="text-sm font-medium">District *</label>
              <select {...register("district", { onChange: () => setValue("municipality", "") })} className={inputCls} disabled={!province}>
                <option value="">Select district</option>
                {loc.districts.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </select>
              <E k="district" />
            </div>
            <div>
              <label className="text-sm font-medium">Municipality / Rural municipality *</label>
              <input {...register("municipality")} list="municipality-options" className={inputCls} placeholder="e.g. Lalitpur Metropolitan City" disabled={!district} />
              <datalist id="municipality-options">{loc.municipalities.map((m) => <option key={m.name} value={m.name} />)}</datalist>
              <E k="municipality" />
            </div>
            <div>
              <label className="text-sm font-medium">Ward no. *</label>
              <input {...register("ward")} type="number" min={1} max={wards ?? 40} className={inputCls} />
              <E k="ward" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-sm font-medium">Street / tole & house details *</label>
              <input {...register("street")} className={inputCls} autoComplete="street-address" />
              <E k="street" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-sm font-medium">Nearby landmark</label>
              <input {...register("landmark")} className={inputCls} placeholder="e.g. Opposite Bhatbhateni" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-sm font-medium">Order notes</label>
              <textarea {...register("notes")} rows={2} className={cn(inputCls, "h-auto py-2")} placeholder="Delivery instructions (optional)" />
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 ring-1 ring-navy/8">
          <h2 className="mb-4 text-lg font-bold text-navy">3. Payment method</h2>
          {methods.length === 0 && <p className="text-sm text-destructive">No payment methods are currently available. Please contact us.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {methods.map((m) => (
              <label key={m.id} className={cn("flex cursor-pointer gap-3 rounded-xl p-4 ring-1 transition", payment === m.id ? "bg-brand-50 ring-2 ring-brand" : "ring-navy/15 hover:ring-navy/40")}>
                <input type="radio" value={m.id} {...register("paymentMethod")} className="mt-1 accent-[var(--color-brand)]" />
                <span>
                  <span className="block text-sm font-semibold text-navy">{m.label}</span>
                  <span className="block text-xs text-muted-foreground">{m.description}</span>
                </span>
              </label>
            ))}
          </div>
          {payment === "bank_transfer" && bankInstructions && <p className="mt-3 whitespace-pre-line rounded-lg bg-surface p-3 text-xs">{bankInstructions}</p>}
          <E k="paymentMethod" />
        </section>
      </div>

      <aside className="h-fit space-y-4 rounded-2xl bg-white p-5 ring-1 ring-navy/8 lg:sticky lg:top-40">
        <h2 className="text-lg font-bold text-navy">Order summary</h2>
        <ul className="max-h-72 divide-y overflow-y-auto">
          {quote.lines.map((l) => (
            <li key={l.key} className="flex gap-3 py-2.5">
              <span className="relative size-14 shrink-0 rounded-lg bg-surface p-1">
                <ProductImage src={l.image} alt={l.name} />
                <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-navy text-[10px] text-white">{l.quantity}</span>
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="line-clamp-2">{l.name}</span>
                {l.variantLabel && <span className="text-xs text-muted-foreground">{l.variantLabel}</span>}
              </span>
              <span className="text-sm font-semibold">{formatNPR(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div>
          <label className="text-sm font-medium">Coupon code</label>
          <input {...register("couponCode")} className={cn(inputCls, "uppercase")} placeholder="Enter code" />
          {quote.couponError && coupon ? <p className="mt-1 text-xs text-destructive">{quote.couponError}</p> : quote.totals.couponApplied ? <p className="mt-1 text-xs text-emerald-600">Coupon applied</p> : null}
        </div>
        <div className={cn("transition", (quoting || stale) && "opacity-50")}>
          <TotalsTable t={quote.totals} shippingKnown={!!province} couponCode={coupon} />
          {quote.eta && province && <p className="mt-2 text-xs text-muted-foreground">Estimated delivery: {quote.eta}{quote.shippingZone ? ` (${quote.shippingZone})` : ""}</p>}
        </div>
        {quote.issues.length > 0 && <p className="text-xs text-amber-700">{quote.issues.join(" ")}</p>}
        <button
          type="submit"
          disabled={submitting || quoting || stale || !quote.lines.length || methods.length === 0}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
        >
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
          {payment && ["esewa", "khalti", "fonepay"].includes(payment) ? `Pay ${formatNPR(quote.totals.total)}` : `Place order · ${formatNPR(quote.totals.total)}`}
        </button>
        <p className="text-center text-xs text-muted-foreground">
          By placing your order you agree to our <Link href="/pages/terms-and-conditions" className="underline">Terms</Link> and{" "}
          <Link href="/pages/return-refund-policy" className="underline">Return Policy</Link>.
        </p>
      </aside>
    </form>
  );
}
