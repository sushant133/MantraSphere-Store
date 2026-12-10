"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/shared/form";
import { submitInquiryAction } from "@/actions/public";
import { INQUIRY_CATEGORIES } from "@/lib/contact";

export function ContactForm({ initial, responseTime }: { initial?: { name?: string; email?: string; phone?: string }; responseTime?: string }) {
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div role="status" className="grid place-items-center py-12 text-center">
        <CheckCircle2 className="size-12 text-emerald-600" />
        <p className="mt-4 text-lg font-bold text-navy">Thank you, we have your message</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          We will reply by email or phone.{responseTime && ` Expected response time: ${responseTime}.`}
        </p>
        <button type="button" onClick={() => setSent(false)} className="mt-5 text-sm font-semibold text-brand-600 hover:underline">
          Send another message
        </button>
      </div>
    );
  return (
    <ActionForm action={submitInquiryAction} onSuccess={() => setSent(true)} className="grid gap-4 sm:grid-cols-2">
      <TextField label="Full Name" name="name" required maxLength={100} autoComplete="name" defaultValue={initial?.name} />
      <TextField label="Email Address" name="email" type="email" required maxLength={160} autoComplete="email" defaultValue={initial?.email} />
      <TextField label="Phone Number" name="phone" type="tel" required autoComplete="tel" placeholder="98XXXXXXXX" defaultValue={initial?.phone} />
      <SelectField label="Inquiry Category" name="category" required placeholder="Choose a category" defaultValue="" options={[...INQUIRY_CATEGORIES]} />
      <TextField label="Subject" name="subject" required maxLength={150} />
      <TextField label="Order ID (optional)" name="orderNumber" maxLength={30} placeholder="e.g. MS26000123" />
      <TextAreaField label="Message" name="message" required minLength={10} maxLength={3000} rows={6} className="sm:col-span-2" />
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="sm:col-span-2">
        <SubmitButton className="h-11 w-full bg-brand px-8 text-white hover:bg-brand-600 sm:w-auto">Send message</SubmitButton>
      </div>
    </ActionForm>
  );
}
