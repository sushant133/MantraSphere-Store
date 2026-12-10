import "server-only";
import { redirect } from "next/navigation";
import { getCustomer, getStaff, type StaffSession, type CustomerSession } from "./session";
import { hasPermission, type Action, type ModuleKey } from "@/lib/permissions";

export class AuthError extends Error {
  constructor(
    message: string,
    public status: 401 | 403 = 403,
  ) {
    super(message);
  }
}

/* --------------------------- For pages / layouts --------------------------- */

export async function requireCustomerPage(next = "/account"): Promise<CustomerSession> {
  const c = await getCustomer();
  if (!c) redirect(`/login?next=${encodeURIComponent(next)}`);
  return c;
}

export async function requireStaffPage(portal: "admin" | "super-admin"): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect(`/login?next=${encodeURIComponent(`/${portal}`)}`);
  if (portal === "super-admin" && !s.isSuperAdmin) redirect("/admin");
  if (portal === "admin" && s.isSuperAdmin) redirect("/super-admin");
  return s;
}

/** Use at the top of every dashboard page. Renders the 403 page when denied. */
export async function requirePermissionPage(portal: string, module: ModuleKey | readonly ModuleKey[], action: Action = "view"): Promise<StaffSession> {
  const s = await requireStaffPage(portal === "super-admin" ? "super-admin" : "admin");
  if (![module].flat().some((m) => hasPermission(s, m, action))) redirect(`/${portal}/forbidden`);
  return s;
}

export async function requireSuperAdminPage(portal: string): Promise<StaffSession> {
  const s = await requireStaffPage(portal === "super-admin" ? "super-admin" : "admin");
  if (!s.isSuperAdmin) redirect(`/${portal}/forbidden`);
  return s;
}

/* ------------------------ For server actions / APIs ------------------------ */

export async function requireCustomer(): Promise<CustomerSession> {
  const c = await getCustomer();
  if (!c) throw new AuthError("Please log in to continue.", 401);
  return c;
}

export async function requirePermission(module: ModuleKey, action: Action): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) throw new AuthError("Your admin session has expired. Please log in again.", 401);
  if (!hasPermission(s, module, action)) {
    throw new AuthError(`You do not have permission to ${action.replace("_", " ")} ${module.replaceAll("_", " ")}.`);
  }
  return s;
}

export async function requireSuperAdmin(): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) throw new AuthError("Your admin session has expired. Please log in again.", 401);
  if (!s.isSuperAdmin) throw new AuthError("Only the Super Admin can perform this action.");
  return s;
}
