import Link from "next/link";
import { Logo } from "@/components/shared/misc";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-surface px-4 text-center">
      <div>
        <Link href="/"><Logo /></Link>
        <p className="mt-10 text-7xl font-extrabold text-navy">404</p>
        <h1 className="mt-2 text-xl font-semibold text-navy">We couldn&apos;t find that page</h1>
        <p className="mt-1 text-sm text-muted-foreground">It may have moved, or the offer may have ended.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">Go home</Link>
          <Link href="/products" className="rounded-full px-5 py-2.5 text-sm font-semibold text-navy ring-1 ring-navy/20">Browse products</Link>
        </div>
      </div>
    </div>
  );
}
