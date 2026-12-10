import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer, getStaff } from "@/lib/auth/session";
import { customerDestination, isStaffPath, staffDestination } from "@/lib/auth/redirects";
import { LoginForm } from "@/components/store/auth-forms";
import { DemoLogins } from "@/components/shared/demo-logins";
import { DEMO_MODE, demoCustomerLogins, demoStaffLogins } from "@/lib/demo";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const raw = (await searchParams).next;
  const next = typeof raw === "string" ? raw : undefined;

  // Already signed in. A requested page only counts for the kind of account that can open it, so a
  // customer asked to sign in to the dashboard (or staff asked to sign in to shop) still gets the form.
  if (!next || isStaffPath(next)) {
    const staff = await getStaff();
    if (staff) redirect(staffDestination(staff, next));
  }
  if (!isStaffPath(next) && (await getCustomer())) redirect(customerDestination(next));

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-navy">Sign in</h1>
      <p className="mb-8 mt-2 text-muted-foreground">Welcome back. Enter your details to continue.</p>
      <LoginForm next={next} allowReset={!DEMO_MODE} />
      <p className="mt-8 border-t pt-6 text-center text-sm text-muted-foreground">
        New customer?{" "}
        <Link href={`/register${next && !isStaffPath(next) ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand-600 hover:underline">
          Create an account
        </Link>
      </p>
      <DemoLogins logins={[...demoCustomerLogins(), ...demoStaffLogins()]} />
    </>
  );
}
