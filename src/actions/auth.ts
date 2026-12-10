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
  toStaffSession,
} from "@/lib/auth/session";
import { runAction, formToObject, UserError, type ActionResult } from "@/lib/action";
import { clearRateLimit, rateLimit } from "@/lib/rate-limit";
import { loginSchema, registerSchema, forgotSchema, resetSchema } from "@/lib/validations";
import { customerDestination, staffDestination } from "@/lib/auth/redirects";
import { mergeGuestCart } from "@/services/cart";
import { sendEmail, appUrl } from "@/lib/email";
import { notifyStaff } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { DEMO_MODE } from "@/lib/demo";

// Equalise timing for unknown accounts.
const DUMMY_HASH = "$2b$12$fYE/II.pUEZo2YEomqkFh.WSsXkzL0y9CuuvB0HR6DNHD.hXYPYzS";

/* ---------------------------------- Login ---------------------------------- */

/**
 * One sign-in for customers, admins and the Super Admin. The account decides which session is created and
 * where to go. Until the password is verified, every account type gets the same limits and the same error,
 * so the form never reveals whether an email belongs to staff, to a customer or to nobody.
 */
export async function loginAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { identifier, password } = loginSchema.parse(formToObject(fd));
    await rateLimit("login-ip", 30, 900);
    await connectDB();
    const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select("+passwordHash");
    // Keyed by account when there is one, so email and username share a single allowance.
    await rateLimit("login", 5, 900, user ? String(user._id) : identifier);
    const scope = user && user.kind !== "customer" ? "staff" : "customer";
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      await recordLoginEvent({ user: user ? String(user._id) : undefined, email: identifier, scope, success: false, reason: "invalid_credentials", event: "failed" });
      throw new UserError("Incorrect email, username or password.");
    }
    const id = String(user._id);
    if (user.status !== "active") {
      await recordLoginEvent({ user: id, email: user.email, scope, success: false, reason: `status_${user.status}`, event: "failed" });
      throw new UserError(scope === "staff" ? `This account is ${user.status}. Contact the Super Admin.` : "Your account has been blocked. Please contact support.");
    }

    await clearRateLimit("login", 900, id);
    await createSession(id, scope);
    await User.updateOne({ _id: id }, { lastLoginAt: new Date() });
    await recordLoginEvent({ user: id, email: user.email, scope, success: true });
    const message = `Welcome back, ${user.name.split(" ")[0]}!`;

    if (scope === "customer") {
      await mergeGuestCart(id);
      return { ok: true, message, redirect: customerDestination(fd.get("next")) };
    }
    const staff = await toStaffSession(user);
    await audit(staff, { action: "login", module: "auth", recordId: id, summary: "Signed in" });
    return { ok: true, message, redirect: staffDestination(staff, fd.get("next")) };
  });
}

/* -------------------------------- Customers -------------------------------- */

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
    return { ok: true, message: "Account created successfully!", redirect: customerDestination(fd.get("next"), "/account") };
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
      await sendEmail(email, "Reset your MantraSphere password", [
        `Hi ${user.name},`,
        "We received a request to reset your password. This link expires in 1 hour. If you did not request it, you can ignore this email.",
      ], { label: "Reset password", url: appUrl(`/reset-password?token=${token}`) });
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
    return { ok: true, message: "Password updated. Please log in with your new password.", redirect: "/login" };
  });
}

/* ---------------------------------- Staff ---------------------------------- */

export async function staffLogoutAction() {
  const staff = await getStaff();
  const userId = await destroySession("staff");
  if (staff && userId) {
    await recordLoginEvent({ user: userId, email: staff.email, scope: "staff", success: true, event: "logout" });
    await audit(staff, { action: "logout", module: "auth", recordId: userId, summary: "Signed out" });
  }
  redirect("/login");
}
