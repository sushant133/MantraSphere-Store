"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { initiatePaymentAction, submitBankReferenceAction } from "@/actions/store";
import { inputCls } from "@/components/shared/form";
import { useRouter } from "next/navigation";

export function RetryPayment({ orderId, token, label }: { orderId: string; token: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      className="rounded-full bg-brand hover:bg-brand-600"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await initiatePaymentAction(orderId, token);
          if (!r.ok || !r.data) return void toast.error(r.ok ? "Could not start payment" : r.message);
          if (r.data.kind === "redirect") window.location.href = r.data.url;
          else {
            const f = document.createElement("form");
            f.method = "POST";
            f.action = r.data.url;
            for (const [k, v] of Object.entries(r.data.fields)) {
              const i = document.createElement("input");
              i.type = "hidden";
              i.name = k;
              i.value = v;
              f.appendChild(i);
            }
            document.body.appendChild(f);
            f.submit();
          }
        })
      }
    >
      {pending && <Loader2 className="size-4 animate-spin" />} {label}
    </Button>
  );
}

export function BankReferenceForm({ orderId, token, current }: { orderId: string; token: string; current?: string }) {
  const [ref, setRef] = useState(current ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await submitBankReferenceAction(orderId, token, ref);
          if (r.ok) toast.success(r.message);
          else toast.error(r.message);
          router.refresh();
        });
      }}
    >
      <input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Bank transaction reference no." />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />} Submit
      </Button>
    </form>
  );
}
