import { notFound } from "next/navigation";
import Link from "next/link";
import mongoose from "mongoose";
import { FileText, Printer } from "lucide-react";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Order, Payment, Invoice, ReturnRequest, type OrderStatus } from "@/models/order";
import { ShippingProvider } from "@/models/system";
import { allowedTransitions } from "@/services/orders";
import { formatDate, formatNPR } from "@/lib/format";
import { PageHeader, Card } from "@/components/dashboard/ui";
import { OrderStatusForm, RefundForm } from "@/components/dashboard/sales-forms";
import { OrderTimeline } from "@/components/store/order-timeline";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge, ProductImage } from "@/components/shared/misc";
import { generateInvoiceAction, verifyPaymentAction } from "@/actions/admin/sales";

export const metadata = { title: "Order details" };

export default async function OrderAdminDetail({ params }: PageProps<"/[portal]/orders/[id]">) {
  const { base, staff } = await dashPage(params, "orders");
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const order = await Order.findById(id).lean();
  if (!order) notFound();
  const [payments, invoice, providers, requests] = await Promise.all([
    Payment.find({ order: id }).sort({ createdAt: -1 }).lean(),
    order.invoice ? Invoice.findById(order.invoice).lean() : null,
    ShippingProvider.find({ isActive: true }).select("name").lean(),
    ReturnRequest.find({ order: id }).sort({ createdAt: -1 }).lean(),
  ]);
  // Filter next statuses by the permissions the staff member actually holds.
  const next = allowedTransitions(order.status as OrderStatus).filter((s) =>
    s === "confirmed" ? hasPermission(staff, "orders", "approve") : s === "rejected" ? hasPermission(staff, "orders", "reject") : hasPermission(staff, "orders", "edit"),
  );
  const a = order.shippingAddress;
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Order ${order.orderNumber}`}
        description={`Placed ${formatDate(order.createdAt, true)}${order.user ? " · registered customer" : " · guest checkout"}`}
        back={{ href: `${base}/orders`, label: "Orders" }}
        actions={
          <>
            <StatusBadge status={order.status} />
            <StatusBadge status={order.paymentStatus} />
            {invoice ? (
              <a href={`/api/invoices/${id}`} target="_blank" className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-white px-3 text-sm">
                <Printer className="size-4" /> Invoice {invoice.invoiceNumber}
              </a>
            ) : (
              hasPermission(staff, "invoices", "create") && !["cancelled", "rejected"].includes(order.status) && (
                <ActionButton action={generateInvoiceAction.bind(null, id)}>
                  <FileText className="size-4" /> Generate invoice
                </ActionButton>
              )
            )}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Items">
            <ul className="divide-y">
              {order.items.map((i) => (
                <li key={String(i._id)} className="flex gap-3 py-3 text-sm">
                  <span className="size-14 shrink-0 rounded-lg border bg-surface p-0.5"><ProductImage src={i.image} alt={i.name} /></span>
                  <div className="flex-1">
                    <Link href={`${base}/products/${i.product}`} className="font-medium hover:text-brand">{i.name}</Link>
                    <p className="text-xs text-muted-foreground">{i.sku}{i.variantLabel ? ` · ${i.variantLabel}` : ""}</p>
                    {i.discountLabel && <p className="text-xs text-brand">{i.discountLabel}{i.flashSale ? " (flash sale)" : ""}</p>}
                  </div>
                  <div className="text-right">
                    <p>{i.quantity} × {formatNPR(i.finalUnitPrice)}</p>
                    {i.finalUnitPrice < i.unitPrice && <p className="text-xs text-muted-foreground line-through">{formatNPR(i.unitPrice)}</p>}
                    <p className="font-semibold">{formatNPR(i.lineTotal)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal (MRP)</dt><dd>{formatNPR(order.subtotal)}</dd></div>
              {order.productDiscount > 0 && <div className="flex justify-between text-emerald-600"><dt>Offer / flash discounts</dt><dd>− {formatNPR(order.productDiscount)}</dd></div>}
              {order.cartDiscount > 0 && <div className="flex justify-between text-emerald-600"><dt>Cart offer</dt><dd>− {formatNPR(order.cartDiscount)}</dd></div>}
              {order.couponDiscount > 0 && <div className="flex justify-between text-emerald-600"><dt>Coupon {order.coupon?.code}</dt><dd>− {formatNPR(order.couponDiscount)}</dd></div>}
              <div className="flex justify-between"><dt>Delivery</dt><dd>{order.shippingFee ? formatNPR(order.shippingFee) : "Free"}</dd></div>
              {order.taxAmount > 0 && <div className="flex justify-between"><dt>VAT {order.vatRate}% {order.taxInclusive ? "(incl.)" : ""}</dt><dd>{formatNPR(order.taxAmount)}</dd></div>}
              <div className="flex justify-between border-t pt-2 text-base font-bold text-navy"><dt>Total</dt><dd>{formatNPR(order.total)}</dd></div>
            </dl>
            {order.appliedPromotions?.length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">Campaigns applied: {order.appliedPromotions.map((p) => `${p.name} (${formatNPR(p.amount ?? 0)})`).join(", ")}</p>
            )}
          </Card>
          <Card title="Tracking timeline">
            <OrderTimeline status={order.status} timeline={JSON.parse(JSON.stringify(order.timeline))} />
            {order.shipment?.trackingNumber && <p className="mt-3 text-sm">Courier <b>{order.shipment.provider}</b> · Tracking <b>{order.shipment.trackingNumber}</b></p>}
          </Card>
          <Card title="Payments">
            {payments.map((p) => {
              const refunded = (p.refunds ?? []).reduce((s, r) => s + (r.amount ?? 0), 0);
              return (
                <div key={String(p._id)} className="mb-4 rounded-lg border p-3 text-sm last:mb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium uppercase">{p.method.replace("_", " ")} · {formatNPR(p.amount)}</span>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[p.gatewayTransactionId && `Txn ${p.gatewayTransactionId}`, p.bankReference && `Bank ref ${p.bankReference}`, p.verifiedAt && `Verified ${formatDate(p.verifiedAt, true)}`, p.failureReason].filter(Boolean).join(" · ")}
                  </p>
                  {(p.refunds ?? []).map((r, k) => (
                    <p key={k} className="text-xs text-orange-700">Refund {formatNPR(r.amount ?? 0)} — {r.reason} ({formatDate(r.at, true)})</p>
                  ))}
                  {["cod", "bank_transfer"].includes(p.method) && ["pending", "initiated"].includes(p.status) && hasPermission(staff, "payments", "approve") && (
                    <div className="mt-2">
                      <ActionButton action={verifyPaymentAction.bind(null, String(p._id))} confirm="Mark this payment as received?" description="Only do this after confirming the money has arrived.">
                        Mark as received
                      </ActionButton>
                    </div>
                  )}
                  {["completed", "partially_refunded"].includes(p.status) && hasPermission(staff, "payments", "edit") && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-brand">Record refund</summary>
                      <div className="mt-2"><RefundForm paymentId={String(p._id)} max={p.amount - refunded} /></div>
                    </details>
                  )}
                </div>
              );
            })}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Update status">
            <OrderStatusForm orderId={id} next={next} providers={providers.map((p) => p.name)} />
          </Card>
          <Card title="Customer">
            <div className="space-y-1 text-sm">
              <p className="font-medium">{order.customer?.name}</p>
              <p>{order.customer?.phone}</p>
              <p>{order.customer?.email}</p>
              {order.user && hasPermission(staff, "customers", "view") && <Link href={`${base}/customers/${order.user}`} className="text-xs text-brand">View customer profile</Link>}
            </div>
          </Card>
          <Card title="Delivery address">
            <div className="space-y-0.5 text-sm">
              <p>{a.street}, Ward {a.ward}</p>
              <p>{a.municipality}, {a.district}</p>
              <p>{a.province}</p>
              {a.landmark && <p className="text-muted-foreground">Landmark: {a.landmark}</p>}
              {order.notes && <p className="mt-2 rounded bg-amber-50 p-2 text-xs">Note: {order.notes}</p>}
            </div>
          </Card>
          {requests.length > 0 && (
            <Card title="Return / cancellation requests" actions={hasPermission(staff, "returns", "view") && <Link href={`${base}/returns`} className="text-xs text-brand">Manage</Link>}>
              {requests.map((r) => (
                <div key={String(r._id)} className="mb-2 text-sm">
                  <span className="capitalize">{r.type}</span> <StatusBadge status={r.status} />
                  <p className="text-xs text-muted-foreground">{r.reason}</p>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
