"use client";

import * as React from "react";
import { useActionState, useEffect, createContext, useContext } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ActionState =
  | { ok: true; message?: string; redirect?: string; data?: unknown }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> }
  | null;

const FieldErrorsContext = createContext<Record<string, string[]>>({});

/**
 * A progressive-enhancement form bound to a server action returning ActionResult.
 * Shows toast feedback, exposes field errors to <FieldError/>, and follows redirects.
 */
export function ActionForm({
  action,
  children,
  className,
  onSuccess,
  resetOnSuccess = false,
  successToast = true,
  inlineError = false,
  ...rest
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  onSuccess?: (state: Extract<ActionState, { ok: true }>) => void;
  resetOnSuccess?: boolean;
  successToast?: boolean;
  /** Show a rejected submission as an alert above the fields instead of a toast. */
  inlineError?: boolean;
} & Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit">) {
  const [state, formAction] = useActionState(action, null);
  const router = useRouter();
  const ref = React.useRef<HTMLFormElement>(null);
  const submitted = React.useRef<FormData | null>(null);

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      if (successToast && state.message) toast.success(state.message);
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
      if (state.redirect) router.push(state.redirect);
      else router.refresh();
    } else {
      if (!inlineError) toast.error(state.message);
      if (ref.current && submitted.current) restoreValues(ref.current, submitted.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <FieldErrorsContext.Provider value={state && !state.ok ? (state.fieldErrors ?? {}) : {}}>
      <form
        ref={ref}
        action={formAction}
        onSubmit={(e) => {
          submitted.current = new FormData(e.currentTarget);
        }}
        className={className}
        {...rest}
      >
        {inlineError && state && !state.ok && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
            {state.message}
          </p>
        )}
        {children}
      </form>
    </FieldErrorsContext.Provider>
  );
}

/** React resets uncontrolled fields after every form action; put the user's input back when it was rejected. */
function restoreValues(form: HTMLFormElement, fd: FormData) {
  const used = new Map<string, number>();
  for (const el of form.elements) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || !el.name) continue;
    if (["hidden", "file", "submit"].includes(el.type)) continue;
    const values = fd.getAll(el.name);
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      el.checked = values.includes(el.value);
      continue;
    }
    const n = used.get(el.name) ?? 0;
    used.set(el.name, n + 1);
    if (typeof values[n] === "string") el.value = values[n];
  }
}

export function FieldError({ name }: { name: string }) {
  const errors = useContext(FieldErrorsContext);
  const msg = errors[name]?.[0];
  if (!msg) return null;
  return <p className="mt-1 text-xs text-destructive">{msg}</p>;
}

export function SubmitButton({
  children,
  className,
  variant,
  name,
  value,
  size,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" name={name} value={value} disabled={pending} variant={variant} size={size} className={className}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </Button>
  );
}

/* ------------------------------ Field helpers ------------------------------ */

export const inputCls =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-60";

export function Field({
  label,
  name,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  name: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={name} className="text-sm font-medium text-foreground">
        {label}
        {required && <span className="text-brand"> *</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

export function TextField({
  label,
  name,
  hint,
  required,
  className,
  ...props
}: { label: string; name: string; hint?: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} name={name} hint={hint} required={required} className={className}>
      <input id={name} name={name} required={required} className={inputCls} {...props} />
    </Field>
  );
}

export function TextAreaField({
  label,
  name,
  hint,
  required,
  className,
  rows = 4,
  ...props
}: { label: string; name: string; hint?: string; className?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} name={name} hint={hint} required={required} className={className}>
      <textarea id={name} name={name} rows={rows} required={required} className={cn(inputCls, "h-auto py-2")} {...props} />
    </Field>
  );
}

export function SelectField({
  label,
  name,
  hint,
  required,
  className,
  options,
  placeholder,
  ...props
}: {
  label: string;
  name: string;
  hint?: string;
  className?: string;
  placeholder?: string;
  options: { value: string; label: string }[];
} & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} name={name} hint={hint} required={required} className={className}>
      <select id={name} name={name} required={required} className={inputCls} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function CheckboxField({
  label,
  name,
  defaultChecked,
  hint,
  value,
}: {
  label: string;
  name: string;
  defaultChecked?: boolean;
  hint?: string;
  value?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input type="checkbox" name={name} value={value ?? "on"} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
