import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { Session, User, Role, LoginEvent, type UserDoc } from "@/models/user";
import { effectivePermissions } from "@/lib/permissions";

export const CUSTOMER_COOKIE = "ms_session";
export const STAFF_COOKIE = "ms_staff";
const CUSTOMER_TTL_DAYS = 30;
const STAFF_TTL_HOURS = 12;

export type Scope = "customer" | "staff";

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 12);
}
export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

export async function requestMeta(): Promise<{ ip: string; userAgent: string }> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  return { ip, userAgent: (h.get("user-agent") ?? "").slice(0, 300) };
}

export async function createSession(userId: string, scope: Scope): Promise<void> {
  await connectDB();
  const token = crypto.randomBytes(32).toString("base64url");
  const ttlMs = scope === "staff" ? STAFF_TTL_HOURS * 3600_000 : CUSTOMER_TTL_DAYS * 86400_000;
  const expiresAt = new Date(Date.now() + ttlMs);
  const meta = await requestMeta();
  await Session.create({ tokenHash: hashToken(token), user: userId, scope, expiresAt, ...meta });
  const jar = await cookies();
  jar.set(scope === "staff" ? STAFF_COOKIE : CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(scope: Scope): Promise<string | null> {
  const jar = await cookies();
  const name = scope === "staff" ? STAFF_COOKIE : CUSTOMER_COOKIE;
  const token = jar.get(name)?.value;
  let userId: string | null = null;
  if (token) {
    await connectDB();
    const s = await Session.findOneAndDelete({ tokenHash: hashToken(token) }).lean();
    userId = s ? String(s.user) : null;
  }
  jar.delete(name);
  return userId;
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await connectDB();
  await Session.deleteMany({ user: userId });
}

export type CustomerSession = {
  id: string;
  name: string;
  email: string;
  phone?: string;
};

export type StaffSession = {
  id: string;
  name: string;
  email: string;
  username?: string;
  avatar?: string;
  kind: "admin" | "super_admin";
  isSuperAdmin: boolean;
  roleName: string;
  permissions: Set<string>;
};

async function loadSession(scope: Scope) {
  const jar = await cookies();
  const token = jar.get(scope === "staff" ? STAFF_COOKIE : CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  await connectDB();
  const session = await Session.findOne({ tokenHash: hashToken(token), scope, expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;
  // Touch at most every 5 minutes to limit writes.
  if (Date.now() - new Date(session.lastSeenAt ?? 0).getTime() > 5 * 60_000) {
    await Session.updateOne({ _id: session._id }, { lastSeenAt: new Date() });
  }
  return session;
}

/** Current logged-in customer, or null. Memoized per request. */
export const getCustomer = cache(async (): Promise<CustomerSession | null> => {
  const session = await loadSession("customer");
  if (!session) return null;
  const user = await User.findById(session.user).lean();
  if (!user || user.kind !== "customer" || user.status !== "active") return null;
  return { id: String(user._id), name: user.name, email: user.email, phone: user.phone ?? undefined };
});

/** Current logged-in staff member (admin or super admin), or null. Memoized per request. */
export const getStaff = cache(async (): Promise<StaffSession | null> => {
  const session = await loadSession("staff");
  if (!session) return null;
  const user = await User.findById(session.user).lean();
  if (!user || user.kind === "customer" || user.status !== "active") return null;
  return toStaffSession(user);
});

export async function getAdminPermissions(admin: Pick<UserDoc, "role" | "permissions">): Promise<Set<string>> {
  const role = admin.role ? await Role.findById(admin.role).lean() : null;
  return effectivePermissions(role?.permissions, admin.permissions);
}

/** Builds the session of a staff user, including what they may do. The caller has already checked kind and status. */
export async function toStaffSession(user: UserDoc): Promise<StaffSession> {
  const isSuperAdmin = user.kind === "super_admin";
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    username: user.username ?? undefined,
    avatar: user.avatar ?? undefined,
    kind: isSuperAdmin ? "super_admin" : "admin",
    isSuperAdmin,
    roleName: isSuperAdmin ? "Super Admin" : "Admin",
    permissions: isSuperAdmin ? new Set() : await getAdminPermissions(user),
  };
}

export async function recordLoginEvent(data: {
  user?: string;
  email: string;
  scope: Scope;
  success: boolean;
  reason?: string;
  event?: "login" | "logout" | "failed";
}) {
  await connectDB();
  const meta = await requestMeta();
  await LoginEvent.create({ ...data, ...meta });
}
