"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextField } from "@/components/shared/form";
import { ImageField } from "@/components/shared/image-upload";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ACTION_LABELS, ALL_PERMISSIONS, MODULES, type Action } from "@/lib/permissions";
import { saveAdminAction, saveAdminPermissionsAction } from "@/actions/admin/security";

type AdminInit = { id: string; name: string; email: string; phone: string; username: string; avatar: string };

export function AdminForm({ initial }: { initial?: AdminInit }) {
  return (
    <ActionForm action={saveAdminAction} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <TextField label="Full name" name="name" defaultValue={initial?.name} required />
        <TextField label="Email" name="email" type="email" defaultValue={initial?.email} required />
        <TextField label="Username" name="username" defaultValue={initial?.username} required hint="The Admin can sign in with this or the email" />
        <TextField label="Phone" name="phone" defaultValue={initial?.phone} />
        <TextField
          label={initial ? "New password" : "Password"}
          name="password"
          type="password"
          autoComplete="new-password"
          required={!initial}
          hint={initial ? "Leave blank to keep the current one. Changing it signs the Admin out." : "At least 8 characters with a letter and a number"}
        />
        <ImageField name="avatar" label="Profile image" defaultValue={initial?.avatar} folder="avatars" />
      </div>
      <SubmitButton className="bg-navy text-white hover:bg-navy-600">{initial ? "Save account" : "Create admin"}</SubmitButton>
    </ActionForm>
  );
}

const GROUPS = [...new Set(MODULES.map((m) => m.group))];
const VIEW_ONLY = MODULES.map((m) => `${m.key}:view`);

/** One switch per area. Switching an area on lets the Admin see it and reveals what else they may do there. */
export function PermissionsForm({ adminId, initial }: { adminId: string; initial: string[] }) {
  const [on, setOn] = useState(() => new Set(initial));
  const [saved, setSaved] = useState(() => new Set(initial));
  const dirty = on.size !== saved.size || [...on].some((p) => !saved.has(p));
  const areas = MODULES.filter((m) => on.has(`${m.key}:view`)).length;

  const change = (permissions: string[], value: boolean) =>
    setOn((prev) => {
      const next = new Set(prev);
      for (const p of permissions) {
        if (value) next.add(p);
        else next.delete(p);
      }
      return next;
    });

  return (
    <ActionForm action={saveAdminPermissionsAction} onSuccess={() => setSaved(new Set(on))}>
      <input type="hidden" name="id" value={adminId} />
      {[...on].map((p) => (
        <input key={p} type="hidden" name="permissions" value={p} />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setOn(new Set(ALL_PERMISSIONS))}>Allow everything</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOn(new Set(VIEW_ONLY))}>View only</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOn(new Set())}>Turn everything off</Button>
      </div>

      {GROUPS.map((g) => (
        <section key={g} aria-label={g} className="mt-6">
          <h3 className="mb-2 text-sm font-semibold text-navy">{g}</h3>
          <ul className="divide-y rounded-xl border">
            {MODULES.filter((m) => m.group === g).map((m) => {
              const all = (m.actions as readonly Action[]).map((a) => `${m.key}:${a}`);
              const extras = (m.actions as readonly Action[]).filter((a) => a !== "view");
              const enabled = on.has(`${m.key}:view`);
              return (
                <li key={m.key} className="p-4">
                  <label className="flex cursor-pointer items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-navy">{m.label}</span>
                      <span className="block text-xs text-muted-foreground">{m.hint}</span>
                    </span>
                    <Switch aria-label={m.label} checked={enabled} onCheckedChange={(v) => change(v ? [`${m.key}:view`] : all, v)} className="data-checked:bg-emerald-600" />
                  </label>
                  {enabled && extras.length > 0 && (
                    <fieldset className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg bg-surface px-3 py-2">
                      <legend className="sr-only">What the Admin can do in {m.label}</legend>
                      <span className="text-xs text-muted-foreground">Can view, and also:</span>
                      {extras.map((a) => (
                        <label key={a} className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
                          <input type="checkbox" checked={on.has(`${m.key}:${a}`)} onChange={(e) => change([`${m.key}:${a}`], e.target.checked)} className="size-4 accent-emerald-600" />
                          {ACTION_LABELS[a]}
                        </label>
                      ))}
                      {!all.every((p) => on.has(p)) && (
                        <button type="button" onClick={() => change(all, true)} aria-label={`Allow all in ${m.label}`} className="min-h-8 text-sm font-medium text-navy underline underline-offset-2">Allow all</button>
                      )}
                    </fieldset>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="sticky bottom-0 -mx-5 mt-6 flex flex-wrap items-center justify-between gap-3 border-t bg-white px-5 py-3">
        <p className="text-sm text-muted-foreground" role="status">
          {dirty ? <span className="font-medium text-brand-600">You have unsaved changes.</span> : `The Admin can open ${areas} of ${MODULES.length} areas.`}
        </p>
        <div className="flex gap-2">
          {dirty && <Button type="button" variant="ghost" onClick={() => setOn(new Set(saved))}>Undo</Button>}
          <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save permissions</SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}
