"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-[70vh] place-items-center px-4 text-center">
      <div>
        <h1 className="text-2xl font-bold text-navy">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please try again. If the problem continues, contact support{error.digest ? ` (ref ${error.digest})` : ""}.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button onClick={reset} className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">Try again</button>
          <Link href="/" className="rounded-full px-5 py-2.5 text-sm font-semibold text-navy ring-1 ring-navy/20">Go home</Link>
        </div>
      </div>
    </div>
  );
}
