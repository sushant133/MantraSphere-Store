import type { Metadata } from "next";
import { asPortal } from "@/lib/portal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Dashboard", template: "%s | MantraSphere Admin" }, robots: { index: false, follow: false } };

export default async function PortalLayout({ children, params }: LayoutProps<"/[portal]">) {
  asPortal((await params).portal); // 404 for anything except /admin and /super-admin
  return <div className="min-h-screen bg-surface">{children}</div>;
}
