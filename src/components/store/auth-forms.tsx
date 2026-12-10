"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ActionForm, SubmitButton, Field, inputCls, CheckboxField } from "@/components/shared/form";
import { cn } from "@/lib/utils";
import { loginAction, registerAction, forgotPasswordAction, resetPasswordAction } from "@/actions/auth";

const field = "h-12 text-base sm:text-sm";
const submit = "h-12 w-full rounded-lg bg-navy text-base font-semibold text-white hover:bg-navy-600";

function PasswordInput({ name, label, autoComplete, hint }: { name: string; label: string; autoComplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} name={name} hint={hint} required>
      <div className="relative">
        <input id={name} name={name} type={show ? "text" : "password"} required autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} className={cn(inputCls, field, "pr-12")} />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-lg text-muted-foreground hover:text-navy" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </div>
    </Field>
  );
}

function AuthField({ label, ...props }: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} name={props.name} required={props.required}>
      <input id={props.name} className={cn(inputCls, field)} {...props} />
    </Field>
  );
}

/** Customers, admins and the Super Admin all sign in here; the server picks the destination. */
export function LoginForm({ next, allowReset = true }: { next?: string; allowReset?: boolean }) {
  return (
    <ActionForm action={loginAction} inlineError className="space-y-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <AuthField label="Email or username" name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      <PasswordInput name="password" label="Password" autoComplete="current-password" />
      {allowReset && (
        <div className="text-right text-sm">
          <Link href="/forgot-password" className="font-medium text-brand-600 hover:underline">Forgot password?</Link>
        </div>
      )}
      <SubmitButton className={submit}>Sign in</SubmitButton>
    </ActionForm>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  return (
    <ActionForm action={registerAction} inlineError className="space-y-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <AuthField label="Full name" name="name" autoComplete="name" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <AuthField label="Email" name="email" type="email" autoComplete="email" required />
        <AuthField label="Mobile number" name="phone" inputMode="tel" placeholder="98XXXXXXXX" autoComplete="tel" required />
      </div>
      <PasswordInput name="password" label="Password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." />
      <PasswordInput name="confirmPassword" label="Confirm password" autoComplete="new-password" />
      <CheckboxField name="marketingConsent" label="Send me offers and festival deals by email" hint="Optional. You can unsubscribe anytime." />
      <SubmitButton className={submit}>Create account</SubmitButton>
    </ActionForm>
  );
}

export function ForgotForm() {
  return (
    <ActionForm action={forgotPasswordAction} inlineError className="space-y-5" resetOnSuccess>
      <AuthField label="Email" name="email" type="email" autoComplete="email" required />
      <SubmitButton className={submit}>Send reset link</SubmitButton>
    </ActionForm>
  );
}

export function ResetForm({ token }: { token: string }) {
  return (
    <ActionForm action={resetPasswordAction} inlineError className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <PasswordInput name="password" label="New password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." />
      <PasswordInput name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
      <SubmitButton className={submit}>Update password</SubmitButton>
    </ActionForm>
  );
}
