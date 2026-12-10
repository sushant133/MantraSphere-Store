"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
  hashToken,
  recordLoginEvent,
  revokeAllSessions,
  getStaff,
} from "@/lib/auth/session";
import { runAction, formToObject, UserError, type ActionResult } from "@/lib/action";
import { rateLimit } from "@/lib/rate-limit";
import { loginSchema, registerSchema, forgotSchema, resetSchema, staffLoginSchema } from "@/lib/validations";
import { mergeGuestCart } from "@/services/cart";
import { sendEmail, appUrl } from "@/lib/email";
import { notifyStaff } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { DEMO_MODE } from "@/lib/demo";

function safeNext(next: unknown, fallback: string) {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/admin") && !s.startsWith("/super-admin") ? s : fallback;
}

// Equalise timing for unknown accounts.
const DUMMY_HASH = "$2b$12$fYE/II.pUEZo2YEomqkFh.WSsXkzL0y9CuuvB0HR6DNHD.hXYPYzS";

/* -------------------------------- Customers -------------------------------- */

export async function loginAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = loginSchema.parse(formToObject(fd));
    await rateLimit("login", 10, 900, data.email);
    await rateLimit("login-ip", 30, 900);
    await connectDB();
    const user = await User.findOne({ email: data.email, kind: "customer" }).select("+passwordHash");
    const ok = await verifyPassword(data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      await recordLoginEvent({ email: data.email, scope: "customer", success: false, reason: "invalid_credentials", event: "failed" });
      throw new UserError("Incorrect email or password.");
    }
    if (user.status !== "active") throw new UserError("Your account has been blocked. Please contact support.");
    await createSession(String(user._id), "customer");
    await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
    await recordLoginEvent({ user: String(user._id), email: data.email, scope: "customer", success: true });
    await mergeGuestCart(String(user._id));
    return { ok: true, message: `Welcome back, ${user.name.split(" ")[0]}!`, redirect: safeNext(fd.get("next"), "/account") };
  });
}

export async function registerAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = registerSchema.parse(formToObject(fd));
    await rateLimit("register", 5, 3600);
    await connectDB();
    const exists = await User.exists({ email: data.email });
    if (exists) throw new UserError("An account with this email already exists. Try logging in.");
    const user = await User.create({
      kind: "customer",
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash: await hashPassword(data.password),
      marketingConsent: !!data.marketingConsent,
    });
    await createSession(String(user._id), "customer");
    await mergeGuestCart(String(user._id));
    await notifyStaff("customers", "new_customer", "New customer registered", `${data.name} (${data.email})`, `/customers/${user._id}`);
    await sendEmail(data.email, "Welcome to MantraSphere Mart", [
      `Hi ${data.name},`,
      "Your MantraSphere Mart account is ready. Explore electronics, appliances and home essentials with delivery across Nepal.",
    ], { label: "Start shopping", url: appUrl("/") });
    return { ok: true, message: "Account created successfully!", redirect: safeNext(fd.get("next"), "/account") };
  });
}

export async function logoutAction() {
  await destroySession("customer");
  redirect("/");
}

export async function forgotPasswordAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    if (DEMO_MODE) throw new UserError("Password reset is disabled on this demo website.");
    const { email } = forgotSchema.parse(formToObject(fd));
    await rateLimit("forgot", 3, 3600, email);
    await connectDB();
    const user = await User.findOne({ email });
    if (user && user.status === "active") {
      const token = crypto.randomBytes(32).toString("base64url");
      user.passwordResetTokenHash = hashToken(token);
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      const isStaff = user.kind !== "customer";
      await sendEmail(email, "Reset your MantraSphere password", [
        `Hi ${user.name},`,
        "We received a request to reset your password. This link expires in 1 hour. If you did not request it, you can ignore this email.",
      ], { label: "Reset password", url: appUrl(`/reset-password?token=${token}${isStaff ? "&staff=1" : ""}`) });
    }
    // Same response whether or not the account exists (no account enumeration).
    return { ok: true, message: "If an account exists for that email, a reset link has been sent." };
  });
}

export async function resetPasswordAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    if (DEMO_MODE) throw new UserError("Password reset is disabled on this demo website.");
    const data = resetSchema.parse(formToObject(fd));
    await rateLimit("reset", 10, 3600);
    await connectDB();
    const user = await User.findOne({ passwordResetTokenHash: hashToken(data.token), passwordResetExpires: { $gt: new Date() } }).select(
      "+passwordResetTokenHash +passwordResetExpires",
    );
    if (!user) throw new UserError("This reset link is invalid or has expired. Please request a new one.");
    user.passwordHash = await hashPassword(data.password);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    user.passwordChangedAt = new Date();
    await user.save();
    await revokeAllSessions(String(user._id));
    const dest = user.kind === "customer" ? "/login" : user.kind === "super_admin" ? "/super-admin/login" : "/admin/login";
    return { ok: true, message: "Password updated. Please log in with your new password.", redirect: dest };
  });
}

/* ---------------------------------- Staff ---------------------------------- */

export async function staffLoginAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const data = staffLoginSchema.parse(formToObject(fd));
    await rateLimit("staff-login", 5, 900, data.identifier);
    await rateLimit("staff-login-ip", 20, 900);
    await connectDB();
    const user = await User.findOne({
      kind: { $in: ["admin", "super_admin"] },
      $or: [{ email: data.identifier }, { username: data.identifier }],
    }).select("+passwordHash");
    const ok = await verifyPassword(data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      await recordLoginEvent({ user: user ? String(user._id) : undefined, email: data.identifier, scope: "staff", success: false, reason: "invalid_credentials", event: "failed" });
      throw new UserError("Invalid credentials.");
    }
    if (user.status !== "active") {
      await recordLoginEvent({ user: String(user._id), email: user.email, scope: "staff", success: false, reason: `status_${user.status}`, event: "failed" });
      throw new UserError(`This account is ${user.status}. Contact the Super Admin.`);
    }
    await createSession(String(user._id), "staff");
    await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
    await recordLoginEvent({ user: String(user._id), email: user.email, scope: "staff", success: true });
    await audit({ id: String(user._id), name: user.name, roleName: user.kind }, { action: "login", module: "auth", recordId: String(user._id), summary: "Signed in" });
    return { ok: true, message: "Signed in", redirect: user.kind === "super_admin" ? "/super-admin" : "/admin" };
  });
}

export async function staffLogoutAction() {
  const staff = await getStaff();
  const userId = await destroySession("staff");
  if (staff && userId) {
    await recordLoginEvent({ user: userId, email: staff.email, scope: "staff", success: true, event: "logout" });
    await audit(staff, { action: "logout", module: "auth", recordId: userId, summary: "Signed out" });
  }
  redirect(staff?.isSuperAdmin ? "/super-admin/login" : "/admin/login");
}
