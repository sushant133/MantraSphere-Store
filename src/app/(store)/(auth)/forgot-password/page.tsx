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
      <h1 className="text-2xl font-bold text-navy">Reset your password</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">Enter your account email and we&apos;ll send you a secure reset link.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-brand hover:underline">Back to login</Link>
      </p>
    </>
  );
}
