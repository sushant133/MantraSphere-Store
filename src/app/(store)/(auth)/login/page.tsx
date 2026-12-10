import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/session";
import { LoginForm } from "@/components/store/auth-forms";
import { DemoLogins } from "@/components/shared/demo-logins";
import { DEMO_MODE, demoCustomerLogins } from "@/lib/demo";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  if (await getCustomer()) redirect(typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/account");
  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Welcome back</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">Log in to track orders, manage your wishlist and check out faster.</p>
      <DemoLogins logins={demoCustomerLogins()} emailField="email" />
      <LoginForm next={typeof next === "string" ? next : undefined} allowReset={!DEMO_MODE} />
      <p className="mt-6 text-center text-sm">
        New to MantraSphere?{" "}
        <Link href={`/register${typeof next === "string" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
