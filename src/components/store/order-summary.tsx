import { formatNPR } from "@/lib/format";
import type { CartTotals } from "@/lib/pricing";

function Row({ label, value, cls }: { label: React.ReactNode; value: string; cls?: string }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${cls ?? ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export function TotalsTable({ t, shippingKnown = true, couponCode }: { t: CartTotals; shippingKnown?: boolean; couponCode?: string }) {
  return (
    <dl className="text-sm">
      <Row label="Subtotal (MRP of items)" value={formatNPR(t.subtotal)} />
      {t.productDiscount > 0 && <Row label="Offer discounts" value={`− ${formatNPR(t.productDiscount)}`} cls="text-emerald-600" />}
      {t.cartDiscount > 0 && <Row label={t.cartPromotion?.name ?? "Cart offer"} value={`− ${formatNPR(t.cartDiscount)}`} cls="text-emerald-600" />}
      {t.couponDiscount > 0 && <Row label={`Coupon ${couponCode ?? ""}`} value={`− ${formatNPR(t.couponDiscount)}`} cls="text-emerald-600" />}
      <Row
        label={<>Delivery {t.freeShippingReason && <span className="text-xs text-emerald-600">({t.freeShippingReason})</span>}</>}
        value={!shippingKnown ? "Calculated at checkout" : t.shippingFee === 0 ? "FREE" : formatNPR(t.shippingFee)}
      />
      {t.taxAmount > 0 && !t.taxInclusive && <Row label="VAT" value={formatNPR(t.taxAmount)} />}
      <div className="mt-2 flex justify-between border-t pt-3 text-base font-bold text-navy">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatNPR(t.total)}</dd>
      </div>
      {t.taxAmount > 0 && t.taxInclusive && <p className="mt-1 text-right text-xs text-muted-foreground">Includes VAT of {formatNPR(t.taxAmount)}</p>}
      {t.productDiscount + t.cartDiscount + t.couponDiscount > 0 && (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs font-medium text-emerald-700">
          You save {formatNPR(t.productDiscount + t.cartDiscount + t.couponDiscount)} on this order
        </p>
      )}
    </dl>
  );
}
