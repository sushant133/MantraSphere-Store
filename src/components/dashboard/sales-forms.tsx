"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextField, TextAreaField, Field, inputCls } from "@/components/shared/form";
import { updateOrderStatusAction, refundPaymentAction, handleReturnAction, updateCustomerAction } from "@/actions/admin/sales";

const LABEL: Record<string, string> = {
  confirmed: "Confirm order",
  rejected: "Reject order",
  processing: "Mark processing / packed",
  shipped: "Mark shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
  returned: "Mark returned (restock)",
};

export function OrderStatusForm({ orderId, next, providers }: { orderId: string; next: string[]; providers: string[] }) {
  const [status, setStatus] = useState(next[0] ?? "");
  if (!next.length) return <p className="text-sm text-muted-foreground">No further status changes are possible for this order.</p>;
  return (
    <ActionForm action={updateOrderStatusAction} className="space-y-3" resetOnSuccess>
      <input type="hidden" name="orderId" value={orderId} />
      <Field label="Next status" name="status">
        <select name="status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
          {next.map((s) => (
            <option key={s} value={s}>{LABEL[s] ?? s}</option>
          ))}
        </select>
      </Field>
      {status === "shipped" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Courier" name="provider">
            <select name="provider" className={inputCls}>
              {providers.length ? providers.map((p) => <option key={p}>{p}</option>) : <option value="">Own delivery</option>}
            </select>
          </Field>
          <TextField label="Tracking number" name="trackingNumber" required />
        </div>
      )}
      <TextAreaField label="Note (visible to customer)" name="note" rows={2} />
      <SubmitButton className={status === "rejected" || status === "cancelled" ? "bg-rose-600" : "bg-navy"}>{LABEL[status] ?? "Update"}</SubmitButton>
    </ActionForm>
  );
}

export function RefundForm({ paymentId, max }: { paymentId: string; max: number }) {
  return (
    <ActionForm action={refundPaymentAction} className="grid gap-3 sm:grid-cols-3" resetOnSuccess>
      <input type="hidden" name="paymentId" value={paymentId} />
      <TextField label={`Amount (max ${max})`} name="amount" type="number" step="0.01" max={max} required />
      <TextField label="Reason" name="reason" required />
      <TextField label="Bank / gateway ref." name="reference" />
      <div className="sm:col-span-3">
        <SubmitButton variant="outline">Record refund</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ReturnDecisionForm({ id, status, type, defaultRefund }: { id: string; status: string; type: string; defaultRefund: number }) {
  const options = status === "pending" ? ["approved", "rejected"] : status === "approved" && type === "return" ? ["completed"] : [];
  if (!options.length) return null;
  return (
    <ActionForm action={handleReturnAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="decision" className={inputCls + " w-36"} aria-label="Decision">
        {options.map((o) => <option key={o} value={o}>{o === "completed" ? "Received & complete" : o === "approved" ? "Approve" : "Reject"}</option>)}
      </select>
      {type === "return" && <input name="refundAmount" type="number" step="0.01" defaultValue={defaultRefund} placeholder="Refund" className={inputCls + " w-28"} aria-label="Refund amount" />}
      <input name="adminNote" placeholder="Note to customer" className={inputCls + " w-48"} aria-label="Note" />
      <SubmitButton size="sm">Save</SubmitButton>
    </ActionForm>
  );
}

export function CustomerEditForm({ c }: { c: { id: string; name: string; email: string; phone: string } }) {
  return (
    <ActionForm action={updateCustomerAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="id" value={c.id} />
      <TextField label="Name" name="name" defaultValue={c.name} required />
      <TextField label="Email" name="email" type="email" defaultValue={c.email} required />
      <TextField label="Phone" name="phone" defaultValue={c.phone} required />
      <div className="sm:col-span-3">
        <SubmitButton size="sm">Save customer</SubmitButton>
      </div>
    </ActionForm>
  );
}
