import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DEMO_MODE } from "@/lib/demo";
import { ForgotForm } from "@/components/store/auth-forms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  if (DEMO_MODE) redirect("/login");
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-navy">Reset your password</h1>
      <p className="mb-8 mt-2 text-muted-foreground">Enter your account email and we&apos;ll send you a secure reset link.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-brand-600 hover:underline">Back to sign in</Link>
      </p>
    </>
  );
}
