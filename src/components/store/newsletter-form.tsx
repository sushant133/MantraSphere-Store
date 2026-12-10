"use client";

import { ActionForm, SubmitButton } from "@/components/shared/form";
import { subscribeNewsletterAction } from "@/actions/store";

export function NewsletterForm() {
  return (
    <ActionForm action={subscribeNewsletterAction} resetOnSuccess className="flex w-full max-w-md gap-2">
      <input
        type="email"
        name="email"
        required
        placeholder="you@example.com"
        aria-label="Email address"
        className="h-11 min-w-0 flex-1 rounded-full border-0 bg-white px-5 text-sm text-foreground outline-none ring-2 ring-transparent focus:ring-brand"
      />
      <SubmitButton className="h-11 rounded-full bg-brand px-6 text-white hover:bg-brand-600">Subscribe</SubmitButton>
    </ActionForm>
  );
}
