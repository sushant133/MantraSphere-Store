"use client";

import { KeyRound } from "lucide-react";

/** Shows demo credentials and fills the login form fields on click. */
export function DemoLogins({ logins, emailField }: { logins: { label: string; email: string; password: string }[]; emailField: string }) {
  if (!logins.length) return null;
  const fill = (email: string, password: string) => {
    const set = (name: string, value: string) => {
      const el = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
      if (!el) return;
      // Use the native setter so React's controlled/uncontrolled inputs register the change.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    set(emailField, email);
    set("password", password);
  };
  return (
    <div className="mb-6 rounded-xl border border-brand/30 bg-brand-50 p-4 text-sm">
      <p className="mb-2 flex items-center gap-2 font-semibold text-navy">
        <KeyRound className="size-4 text-brand" /> Demo website — sample login{logins.length > 1 ? "s" : ""}
      </p>
      <ul className="space-y-2">
        {logins.map((l) => (
          <li key={l.email} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-xs font-medium text-muted-foreground">{l.label}</span>
              <span className="block break-all font-mono text-xs text-navy">{l.email}</span>
              <span className="block font-mono text-xs text-navy">Password: {l.password}</span>
            </span>
            <button type="button" onClick={() => fill(l.email, l.password)} className="rounded-lg bg-navy px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-700">
              Use this login
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
