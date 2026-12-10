/** Where to send people after sign-in. Pure, so every open-redirect and role rule is unit-tested. */
import { DASHBOARD_NAV, canOpen } from "../nav";
import type { Principal } from "../permissions";

const PORTAL = /^\/(?:super-admin|admin)(?=[/?#]|$)/;
const AUTH_PAGE = /^\/(?:login|register|forgot-password|reset-password)(?=[/?#]|$)/;

/** A normalised same-site path, or null. Parsed like a browser would, so `//host`, `/\host` and `/<tab>/host` are rejected. */
function localPath(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;
  try {
    const u = new URL(next, "http://local.invalid");
    const path = u.pathname + u.search + u.hash;
    return u.origin === "http://local.invalid" && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}

export function isStaffPath(next: unknown): boolean {
  const p = localPath(next);
  return !!p && PORTAL.test(p);
}

/** Customers return to the store page that asked them to sign in (such as checkout), otherwise to the homepage. */
export function customerDestination(next?: unknown, fallback = "/"): string {
  const p = localPath(next);
  return p && !PORTAL.test(p) && !AUTH_PAGE.test(p) ? p : fallback;
}

/**
 * Staff return to the dashboard page they asked for, inside their own portal. Otherwise they land on the
 * dashboard, or on the first module they can view when the dashboard itself was not granted.
 */
export function staffDestination(staff: Principal, next?: unknown): string {
  const base = staff.isSuperAdmin ? "/super-admin" : "/admin";
  const p = localPath(next);
  if (p && PORTAL.test(p)) {
    const rest = p.replace(PORTAL, "");
    if (!/^\/?$/.test(rest) && !/^\/(?:login|forbidden)(?=[/?#]|$)/.test(rest)) return base + rest;
  }
  const first = DASHBOARD_NAV.flatMap((g) => g.items).find((i) => canOpen(staff, i));
  return base + (first?.href ?? "");
}
