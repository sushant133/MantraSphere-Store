"use client";

import { ActionForm, SubmitButton, TextField } from "@/components/shared/form";
import { staffLoginAction } from "@/actions/auth";

export function StaffLoginForm() {
  return (
    <ActionForm action={staffLoginAction} className="space-y-4">
      <TextField label="Email or username" name="identifier" autoComplete="username" required />
      <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton className="h-10 w-full bg-navy">Sign in</SubmitButton>
    </ActionForm>
  );
}
