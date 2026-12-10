import type { Metadata } from "next";
import { PasswordForm } from "@/components/store/account-forms";

export const metadata: Metadata = { title: "Change password" };

export default function PasswordPage() {
  return (
    <section className="rounded-2xl bg-white p-6 ring-1 ring-navy/8">
      <h1 className="mb-1 text-xl font-bold text-navy">Change password</h1>
      <p className="mb-5 text-sm text-muted-foreground">For your security, other devices will be signed out.</p>
      <PasswordForm />
    </section>
  );
}
