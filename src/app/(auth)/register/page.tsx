import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/session";
import { customerDestination } from "@/lib/auth/redirects";
import { RegisterForm } from "@/components/store/auth-forms";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next } = await searchParams;
  if (await getCustomer()) redirect(customerDestination(next, "/account"));
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-navy">Create your account</h1>
      <p className="mb-8 mt-2 text-muted-foreground">Faster checkout, order tracking and exclusive festival offers.</p>
      <RegisterForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-center text-sm">
        Already have an account? <Link href={`/login${typeof next === "string" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand-600 hover:underline">Sign in</Link>
      </p>
    </>
  );
}
