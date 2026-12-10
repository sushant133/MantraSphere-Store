import { redirect } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getStaff } from "@/lib/auth/session";
import { asPortal } from "@/lib/portal";
import { Logo, LogoFull } from "@/components/shared/misc";
import { StaffLoginForm } from "@/components/dashboard/staff-login-form";
import { DemoLogins } from "@/components/shared/demo-logins";
import { DEMO_MODE, demoStaffLogins } from "@/lib/demo";

export const metadata = { title: "Staff sign in" };

export default async function StaffLoginPage({ params }: PageProps<"/[portal]/login">) {
  const portal = asPortal((await params).portal);
  const staff = await getStaff();
  if (staff) redirect(staff.isSuperAdmin ? "/super-admin" : "/admin");
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex">
        <Logo light />
        <div>
          <div className="mb-6 inline-grid place-items-center rounded-3xl bg-white p-5 shadow-lg">
            <LogoFull size={150} />
          </div>
          <ShieldCheck className="size-10 text-brand" />
          <h1 className="mt-4 text-4xl font-bold leading-tight">{portal === "super-admin" ? "Super Admin Console" : "Admin Dashboard"}</h1>
          <p className="mt-3 max-w-md text-white/70">Manage products, orders, promotions and your team. Every action is permission-checked and audit-logged.</p>
        </div>
        <p className="text-xs text-white/50">Authorized personnel only. Activity is monitored.</p>
        <div className="pointer-events-none absolute -bottom-24 -right-24 size-96 rounded-full border-[48px] border-white/5" />
      </div>
      <div className="grid place-items-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-bold text-navy">Sign in</h2>
          <p className="mb-6 mt-1 text-sm text-muted-foreground">Use your staff email or username.</p>
          <DemoLogins logins={demoStaffLogins()} emailField="identifier" />
          <StaffLoginForm />
          {!DEMO_MODE && (
            <p className="mt-6 text-center text-xs text-muted-foreground">
              Forgot your password? <Link href="/forgot-password" className="text-brand">Reset it</Link> or contact the Super Admin.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
