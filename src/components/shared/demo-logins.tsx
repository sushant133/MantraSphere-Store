"use client";

import { KeyRound } from "lucide-react";
import type { DemoLogin } from "@/lib/demo";

/** Demo website only: lists the published sample accounts and fills the sign-in form on click. */
export function DemoLogins({ logins }: { logins: DemoLogin[] }) {
  if (!logins.length) return null;
  const fill = (l: DemoLogin) => {
    for (const [name, value] of [["identifier", l.email], ["password", l.password]]) {
      const el = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
      if (el) el.value = value;
    }
    document.querySelector<HTMLInputElement>('input[name="identifier"]')?.focus();
  };
  return (
    <section aria-labelledby="demo-title" className="mt-6 rounded-xl bg-brand-50 p-4 text-sm ring-1 ring-brand/25">
      <h2 id="demo-title" className="flex items-center gap-2 font-semibold text-navy">
        <KeyRound className="size-4 text-brand-600" /> Demo website: sample accounts
      </h2>
      <ul className="mt-2 divide-y divide-brand/15">
        {logins.map((l) => (
          <li key={l.email} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 text-xs text-navy">
              <span className="block text-sm font-medium">{l.label}</span>
              <span className="block break-all">{l.email}</span>
              <span className="block break-all">Password: {l.password}</span>
            </span>
            <button type="button" onClick={() => fill(l)} className="shrink-0 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-navy ring-1 ring-navy/15 hover:ring-navy">
              Use this login
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
