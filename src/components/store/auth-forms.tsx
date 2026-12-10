"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ActionForm, SubmitButton, TextField, Field, inputCls, CheckboxField } from "@/components/shared/form";
import { loginAction, registerAction, forgotPasswordAction, resetPasswordAction } from "@/actions/auth";

function PasswordInput({ name, label, autoComplete, hint }: { name: string; label: string; autoComplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} name={name} hint={hint} required>
      <div className="relative">
        <input id={name} name={name} type={show ? "text" : "password"} required autoComplete={autoComplete} className={inputCls + " pr-10"} />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </Field>
  );
}

export function LoginForm({ next, allowReset = true }: { next?: string; allowReset?: boolean }) {
  return (
    <ActionForm action={loginAction} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required />
      <PasswordInput name="password" label="Password" autoComplete="current-password" />
      {allowReset && (
        <div className="text-right text-sm">
          <Link href="/forgot-password" className="text-brand hover:underline">Forgot password?</Link>
        </div>
      )}
      <SubmitButton className="h-11 w-full rounded-full bg-navy">Log in</SubmitButton>
    </ActionForm>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  return (
    <ActionForm action={registerAction} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <TextField label="Full name" name="name" autoComplete="name" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField label="Mobile number" name="phone" inputMode="tel" placeholder="98XXXXXXXX" autoComplete="tel" required />
      </div>
      <PasswordInput name="password" label="Password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." />
      <PasswordInput name="confirmPassword" label="Confirm password" autoComplete="new-password" />
      <CheckboxField name="marketingConsent" label="Send me offers and festival deals by email" hint="Optional. You can unsubscribe anytime." />
      <SubmitButton className="h-11 w-full rounded-full bg-brand hover:bg-brand-600">Create account</SubmitButton>
    </ActionForm>
  );
}

export function ForgotForm() {
  return (
    <ActionForm action={forgotPasswordAction} className="space-y-4" resetOnSuccess>
      <TextField label="Email" name="email" type="email" autoComplete="email" required />
      <SubmitButton className="h-11 w-full rounded-full bg-navy">Send reset link</SubmitButton>
    </ActionForm>
  );
}

export function ResetForm({ token }: { token: string }) {
  return (
    <ActionForm action={resetPasswordAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <PasswordInput name="password" label="New password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." />
      <PasswordInput name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
      <SubmitButton className="h-11 w-full rounded-full bg-navy">Update password</SubmitButton>
    </ActionForm>
  );
}
