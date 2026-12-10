import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/shared/misc";
import { getSettings } from "@/services/settings";

export const dynamic = "force-dynamic";

/** Focused, full-screen layout for sign-in, registration and password reset. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <div className="grid min-h-dvh flex-1 bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-navy text-white lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hero/electronics-mobile.webp" alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-navy via-navy/80 to-navy/25" />
        <div className="relative p-12 xl:p-16">
          <Link href="/" aria-label={`${s.storeName} home`} className="inline-block">
            <Logo light />
          </Link>
          <p className="mt-14 max-w-md text-4xl font-bold leading-tight text-balance">Home essentials, all in one place</p>
          {s.tagline && <p className="mt-4 max-w-sm text-white/80">{s.tagline}</p>}
        </div>
      </aside>

      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label={`${s.storeName} home`} className="lg:hidden">
            <Logo size={36} />
          </Link>
          <Link href="/" className="ml-auto inline-flex min-h-10 shrink-0 items-center gap-1.5 text-sm font-medium text-navy hover:text-brand-600">
            <ArrowLeft className="size-4" /> Back to store
          </Link>
        </div>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</main>
      </div>
    </div>
  );
}
