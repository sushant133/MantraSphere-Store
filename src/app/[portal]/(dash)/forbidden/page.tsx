import Link from "next/link";
import { ShieldX } from "lucide-react";
import { anyStaffPage } from "@/lib/portal";

export const metadata = { title: "Access denied" };

export default async function ForbiddenPage({ params }: PageProps<"/[portal]/forbidden">) {
  const { base } = await anyStaffPage(params);
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <ShieldX className="mx-auto size-14 text-rose-500" />
        <h1 className="mt-4 text-2xl font-bold text-navy">You don&apos;t have access to this page</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ask the Super Admin to grant you the required permission.</p>
        <Link href={base} className="mt-6 inline-block rounded-lg bg-navy px-4 py-2 text-sm text-white">Back to dashboard</Link>
      </div>
    </div>
  );
}
