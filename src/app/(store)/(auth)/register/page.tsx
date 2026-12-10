import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/session";
import { RegisterForm } from "@/components/store/auth-forms";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next } = await searchParams;
  if (await getCustomer()) redirect("/account");
  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Create your account</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">Faster checkout, order tracking and exclusive festival offers.</p>
      <RegisterForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-center text-sm">
        Already have an account? <Link href="/login" className="font-semibold text-brand hover:underline">Log in</Link>
      </p>
    </>
  );
}
