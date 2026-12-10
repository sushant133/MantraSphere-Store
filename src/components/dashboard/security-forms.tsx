"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextField, Field, inputCls, TextAreaField } from "@/components/shared/form";
import { ImageField } from "@/components/shared/image-upload";
import { PermissionMatrix } from "./permission-matrix";
import { saveAdminAction, saveRoleAction } from "@/actions/admin/security";

type RoleOpt = { id: string; name: string; permissions: string[] };
type AdminInit = { id?: string; name?: string; email?: string; phone?: string; username?: string; avatar?: string; role?: string; permissions?: string[]; status?: string };

export function AdminForm({ initial, roles, grantable }: { initial?: AdminInit; roles: RoleOpt[]; grantable: string[] | null }) {
  const [role, setRole] = useState(initial?.role ?? "");
  const inherited = roles.find((r) => r.id === role)?.permissions ?? [];
  return (
    <ActionForm action={saveAdminAction} className="space-y-6">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-2">
        <TextField label="Full name" name="name" defaultValue={initial?.name} required />
        <TextField label="Email" name="email" type="email" defaultValue={initial?.email} required />
        <TextField label="Username" name="username" defaultValue={initial?.username} required hint="Used to sign in" />
        <TextField label="Phone" name="phone" defaultValue={initial?.phone} />
        <TextField
          label={initial?.id ? "Reset password" : "Initial password"}
          name="password"
          type="password"
          autoComplete="new-password"
          required={!initial?.id}
          hint={initial?.id ? "Leave blank to keep the current password. Resetting signs the admin out." : "Min 8 chars with a letter and a number."}
        />
        <Field label="Account status" name="status" required>
          <select name="status" defaultValue={initial?.status ?? "active"} className={inputCls}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
        </Field>
        <Field label="Role" name="role" hint="Role permissions are inherited. Add individual permissions below.">
          <select name="role" value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
            <option value="">No role (individual permissions only)</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <ImageField name="avatar" label="Profile image" defaultValue={initial?.avatar} folder="avatars" />
      </div>
      <div className="rounded-xl border bg-white p-5">
        <h2 className="mb-1 font-semibold text-navy">Individual permissions</h2>
        <p className="mb-4 text-xs text-muted-foreground">Decide exactly what this admin can see, create, edit, delete, approve, publish and export. Enforced on every page and API.</p>
        <PermissionMatrix initial={initial?.permissions ?? []} inherited={inherited} grantable={grantable} />
      </div>
      <SubmitButton className="bg-brand text-white hover:bg-brand-600">{initial?.id ? "Save changes" : "Create admin"}</SubmitButton>
    </ActionForm>
  );
}

export function RoleForm({ initial, grantable }: { initial?: { id?: string; name?: string; description?: string; permissions?: string[] }; grantable: string[] | null }) {
  return (
    <ActionForm action={saveRoleAction} className="space-y-6">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-2">
        <TextField label="Role name" name="name" defaultValue={initial?.name} required placeholder="e.g. Marketing Manager" />
        <TextAreaField label="Description" name="description" defaultValue={initial?.description} rows={2} />
      </div>
      <div className="rounded-xl border bg-white p-5">
        <h2 className="mb-4 font-semibold text-navy">Permissions</h2>
        <PermissionMatrix initial={initial?.permissions ?? []} grantable={grantable} />
      </div>
      <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save role</SubmitButton>
    </ActionForm>
  );
}
