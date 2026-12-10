import { redirect } from "next/navigation";
import { asPortal } from "@/lib/portal";

/** Old staff sign-in address, kept for bookmarks and earlier emails. Everyone now signs in at /login. */
export default async function PortalLoginRedirect({ params }: PageProps<"/[portal]/login">) {
  const portal = asPortal((await params).portal);
  redirect(`/login?next=${encodeURIComponent(`/${portal}`)}`);
}
