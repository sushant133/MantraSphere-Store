"use client";

import { useMemo, useState } from "react";
import { Check, Eye } from "lucide-react";
import { MODULES, ACTIONS, ACTION_LABELS, type Action } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Permission matrix editor. Renders hidden `permissions[]` inputs so it works
 * inside any server-action form. `locked` permissions (from the role) are shown
 * as inherited; `grantable` limits what a non-super-admin may tick.
 */
export function PermissionMatrix({
  name = "permissions[]",
  initial,
  inherited = [],
  grantable,
}: {
  name?: string;
  initial: string[];
  inherited?: string[];
  grantable?: string[] | null;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set(initial));
  const [preview, setPreview] = useState(false);
  const inh = useMemo(() => new Set(inherited), [inherited]);
  const can = (p: string) => !grantable || grantable.includes(p);
  const toggle = (p: string, on?: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      const v = on ?? !n.has(p);
      if (v && can(p)) n.add(p);
      else n.delete(p);
      return n;
    });
  const setMany = (ps: string[], on: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      for (const p of ps) if (on && can(p)) n.add(p);
      else if (!on) n.delete(p);
      return n;
    });
  const all = MODULES.flatMap((m) => (m.actions as readonly Action[]).map((a) => `${m.key}:${a}`));
  const groups = [...new Set(MODULES.map((m) => m.group))];
  const effective = new Set([...sel, ...inh]);

  return (
    <div className="space-y-3">
      {[...sel].map((p) => (
        <input key={p} type="hidden" name={name} value={p} />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setMany(all, true)}>Select all</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setMany(all, false)}>Deselect all</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setMany(MODULES.map((m) => `${m.key}:view`), true)}>View-only on all modules</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setSel(new Set(initial))}>Reset</Button>
        <Button type="button" size="sm" variant={preview ? "default" : "ghost"} onClick={() => setPreview((p) => !p)}>
          <Eye className="size-4" /> Permission preview
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">{effective.size} permission(s) effective</span>
      </div>

      {preview && (
        <div className="rounded-xl border bg-navy-50 p-4 text-sm">
          <p className="mb-2 font-semibold text-navy">This user will be able to:</p>
          {effective.size === 0 ? (
            <p className="text-muted-foreground">Nothing — the sidebar will be empty and every module will be denied.</p>
          ) : (
            <ul className="grid gap-1 sm:grid-cols-2">
              {MODULES.filter((m) => (m.actions as readonly Action[]).some((a) => effective.has(`${m.key}:${a}`))).map((m) => (
                <li key={m.key}>
                  <b>{m.label}:</b> {(m.actions as readonly Action[]).filter((a) => effective.has(`${m.key}:${a}`)).map((a) => ACTION_LABELS[a]).join(", ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="sticky top-0 bg-surface text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Module</th>
              {ACTIONS.map((a) => (
                <th key={a} className="px-1.5 py-2.5 text-center font-semibold">{ACTION_LABELS[a]}</th>
              ))}
              <th className="px-3 py-2.5 text-center font-semibold">Module</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <FragmentRows key={g} title={g}>
                {MODULES.filter((m) => m.group === g).map((m) => {
                  const mp = (m.actions as readonly Action[]).map((a) => `${m.key}:${a}`);
                  const allOn = mp.every((p) => effective.has(p));
                  return (
                    <tr key={m.key} className="border-t hover:bg-surface/40">
                      <td className="px-3 py-2 font-medium text-navy">{m.label}</td>
                      {ACTIONS.map((a) => {
                        const p = `${m.key}:${a}`;
                        if (!(m.actions as readonly Action[]).includes(a)) return <td key={a} className="text-center text-muted-foreground/30">—</td>;
                        const inherited = inh.has(p);
                        const on = sel.has(p) || inherited;
                        const disabled = inherited || !can(p);
                        return (
                          <td key={a} className="px-1.5 py-2 text-center">
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => toggle(p)}
                              title={inherited ? "Granted by role" : !can(p) ? "You can't grant this" : `${ACTION_LABELS[a]} ${m.label}`}
                              aria-pressed={on}
                              aria-label={`${ACTION_LABELS[a]} ${m.label}`}
                              className={cn(
                                "mx-auto grid size-6 place-items-center rounded-md border transition",
                                on ? (inherited ? "border-navy/30 bg-navy-50 text-navy" : "border-brand bg-brand text-white") : "border-input bg-white hover:border-navy",
                                disabled && !on && "cursor-not-allowed opacity-40",
                              )}
                            >
                              {on && <Check className="size-3.5" />}
                            </button>
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap px-3 py-2 text-center">
                        <button type="button" className="text-xs font-medium text-brand hover:underline" onClick={() => setMany(mp, !allOn)}>
                          {allOn ? "Disable" : "Enable all"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </FragmentRows>
            ))}
          </tbody>
        </table>
      </div>
      {inherited.length > 0 && <p className="text-xs text-muted-foreground">Light-blue ticks are granted by the assigned role; orange ticks are individual extra permissions.</p>}
    </div>
  );
}

function FragmentRows({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-surface/60">
        <td colSpan={ACTIONS.length + 2} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</td>
      </tr>
      {children}
    </>
  );
}
