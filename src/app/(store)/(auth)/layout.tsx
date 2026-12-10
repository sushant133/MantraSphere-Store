import Link from "next/link";
import { LogoFull } from "@/components/shared/misc";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-x grid min-h-[70vh] place-items-center py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy/8 sm:p-8">
        <div className="mb-5 flex justify-center">
          <Link href="/" aria-label="MantraSphere Mart home">
            <LogoFull size={84} />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
