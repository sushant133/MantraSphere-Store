import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DEMO_MODE } from "@/lib/demo";
import { ResetForm } from "@/components/store/auth-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  if (DEMO_MODE) redirect("/login");
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length < 20) {
    return (
      <>
        <h1 className="text-2xl font-bold text-navy">Invalid link</h1>
        <p className="mt-2 text-sm text-muted-foreground">This password reset link is invalid.</p>
        <Link href="/forgot-password" className="mt-4 inline-block font-semibold text-brand">Request a new link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold text-navy">Choose a new password</h1>
      <ResetForm token={token} />
    </>
  );
}
