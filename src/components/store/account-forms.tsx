"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextField, Field, inputCls, CheckboxField, TextAreaField, SelectField } from "@/components/shared/form";
import { updateProfileAction, changePasswordAction, saveAddressAction, requestReturnAction } from "@/actions/store";
import { useNepalLocations } from "./location-fields";
import { ImageField } from "@/components/shared/image-upload";

export function ProfileForm({ name, email, phone, marketingConsent }: { name: string; email: string; phone: string; marketingConsent: boolean }) {
  return (
    <ActionForm action={updateProfileAction} className="grid gap-4 sm:grid-cols-2">
      <TextField label="Full name" name="name" defaultValue={name} required />
      <TextField label="Email" name="email" defaultValue={email} disabled hint="Contact support to change your email." />
      <TextField label="Mobile number" name="phone" defaultValue={phone} required />
      <div className="sm:col-span-2">
        <CheckboxField name="marketingConsent" defaultChecked={marketingConsent} label="Email me offers, festival deals and cart reminders" />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton className="bg-navy">Save changes</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePasswordAction} resetOnSuccess className="max-w-md space-y-4">
      <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
      <TextField label="New password" name="password" type="password" autoComplete="new-password" required hint="At least 8 characters with a letter and a number." />
      <TextField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" required />
      <SubmitButton className="bg-navy">Update password</SubmitButton>
    </ActionForm>
  );
}

type Addr = { id?: string; label?: string; isDefault?: boolean; address?: { fullName?: string; phone?: string; province?: string; district?: string; municipality?: string; ward?: number; street?: string; landmark?: string } };

export function AddressForm({ initial }: { initial?: Addr }) {
  const a = initial?.address ?? {};
  const [province, setProvince] = useState(a.province ?? "");
  const [district, setDistrict] = useState(a.district ?? "");
  const loc = useNepalLocations(province, district);
  return (
    <ActionForm action={saveAddressAction} className="grid gap-4 sm:grid-cols-2">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Label" name="label" defaultValue={initial?.label ?? "Home"} placeholder="Home, Office…" />
      <TextField label="Recipient name" name="fullName" defaultValue={a.fullName} required />
      <TextField label="Phone" name="phone" defaultValue={a.phone} required />
      <Field label="Province" name="province" required>
        <select name="province" className={inputCls} value={province} onChange={(e) => { setProvince(e.target.value); setDistrict(""); }} required>
          <option value="">Select</option>
          {loc.provinces.map((p) => <option key={p.name}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="District" name="district" required>
        <select name="district" className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)} required disabled={!province}>
          <option value="">Select</option>
          {loc.districts.map((p) => <option key={p.name}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Municipality" name="municipality" required>
        <input name="municipality" list="addr-municipalities" className={inputCls} defaultValue={a.municipality} required />
        <datalist id="addr-municipalities">{loc.municipalities.map((p) => <option key={p.name} value={p.name} />)}</datalist>
      </Field>
      <TextField label="Ward no." name="ward" type="number" min={1} max={40} defaultValue={a.ward} required />
      <TextField label="Street / tole" name="street" defaultValue={a.street} required className="sm:col-span-2" />
      <TextField label="Landmark" name="landmark" defaultValue={a.landmark} className="sm:col-span-2" />
      <div className="sm:col-span-2">
        <CheckboxField name="isDefault" defaultChecked={initial?.isDefault} label="Use as my default address" />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton className="bg-navy">Save address</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ReturnRequestForm({ orderId, canCancel, canReturn }: { orderId: string; canCancel: boolean; canReturn: boolean }) {
  const options = [
    ...(canCancel ? [{ value: "cancellation", label: "Cancel this order" }] : []),
    ...(canReturn ? [{ value: "return", label: "Return items" }] : []),
  ];
  if (!options.length) return null;
  return (
    <ActionForm action={requestReturnAction} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <SelectField label="Request type" name="type" options={options} />
      <TextAreaField label="Reason" name="reason" required rows={3} placeholder="Tell us what went wrong" />
      {canReturn && <ImageField name="images" label="Photo (optional, for returns)" folder="returns" />}
      <SubmitButton variant="outline">Submit request</SubmitButton>
    </ActionForm>
  );
}
