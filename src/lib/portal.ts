import "server-only";
import { notFound } from "next/navigation";
import { requirePermissionPage, requireSuperAdminPage, requireStaffPage } from "@/lib/auth/guards";
import type { Action, ModuleKey } from "@/lib/permissions";

export type Portal = "admin" | "super-admin";

export function asPortal(p: string): Portal {
  if (p !== "admin" && p !== "super-admin") notFound();
  return p;
}

/**
 * Standard entry for every dashboard page: validates the portal segment and
 * enforces the module permission (any one of them, if several) on the server before any data is read.
 */
export async function dashPage(params: Promise<{ portal: string }>, module: ModuleKey | readonly ModuleKey[], action: Action = "view") {
  const portal = asPortal((await params).portal);
  const staff = await requirePermissionPage(portal, module, action);
  return { portal, base: `/${portal}`, staff };
}

export async function superPage(params: Promise<{ portal: string }>) {
  const portal = asPortal((await params).portal);
  const staff = await requireSuperAdminPage(portal);
  return { portal, base: `/${portal}`, staff };
}

export async function anyStaffPage(params: Promise<{ portal: string }>) {
  const portal = asPortal((await params).portal);
  const staff = await requireStaffPage(portal);
  return { portal, base: `/${portal}`, staff };
}
