"use server";

import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { getAdminPermissions, hashPassword, revokeAllSessions } from "@/lib/auth/session";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { adminSchema } from "@/lib/validations";
import { requireView, sanitizePermissions } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { sendEmail, appUrl } from "@/lib/email";
import { isProtectedDemoEmail } from "@/lib/demo";

/* The store has one Admin account. Only the Super Admin can create, change or remove it. */

async function findAdmin(id: unknown) {
  await connectDB();
  // `kind` keeps the Super Admin and customers out of reach of these actions.
  const admin = await User.findOne({ _id: assertObjectId(String(id ?? "")), kind: "admin" });
  if (!admin) throw new UserError("Admin not found.");
  return admin;
}

export async function saveAdminAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireSuperAdmin();
    const raw = formToObject(fd);
    const data = adminSchema.parse(raw);
    const { password, ...account } = data;

    if (raw.id) {
      const admin = await findAdmin(raw.id);
      if (isProtectedDemoEmail(admin.email) && (password || account.email !== admin.email)) {
        throw new UserError("The demo admin's email and password are locked on this demo website.");
      }
      const before = { name: admin.name, email: admin.email, username: admin.username, phone: admin.phone };
      admin.set(account);
      if (password) {
        admin.passwordHash = await hashPassword(password);
        admin.passwordChangedAt = new Date();
      }
      await admin.save();
      if (password) await revokeAllSessions(String(admin._id));
      await audit(actor, { action: "update", module: "admins", recordId: String(admin._id), summary: `Updated admin ${account.name}${password ? " (password reset)" : ""}`, before, after: account });
      revalidatePath("/", "layout");
      return { ok: true, message: "Admin account saved" };
    }

    if (!password) throw new UserError("Set an initial password for the Admin.");
    await connectDB();
    if (await User.exists({ kind: "admin" })) throw new UserError("There is already an Admin account. Only one is allowed.");
    // Starts with no access: the Super Admin switches permissions on next.
    const admin = await User.create({ ...account, kind: "admin", permissions: [], status: "active", passwordHash: await hashPassword(password), createdBy: actor.id });
    await audit(actor, { action: "create", module: "admins", recordId: String(admin._id), summary: `Created admin ${account.name}`, after: { email: account.email } });
    await sendEmail(account.email, "Your MantraSphere admin account", [
      `Hi ${account.name},`,
      "An admin account has been created for you on MantraSphere Mart. The Super Admin will share your initial password separately.",
    ], { label: "Sign in", url: appUrl("/login") });
    revalidatePath("/", "layout");
    return { ok: true, message: "Admin created. Now choose what they can do." };
  });
}

export async function saveAdminPermissionsAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireSuperAdmin();
    const admin = await findAdmin(fd.get("id"));
    const before = [...(await getAdminPermissions(admin))];
    const permissions = requireView(sanitizePermissions(fd.getAll("permissions")));
    // Clearing the old role makes this list the whole truth, so anything switched off is really off.
    admin.set({ permissions, role: null });
    await admin.save();
    const added = permissions.filter((p) => !before.includes(p));
    const removed = before.filter((p) => !(permissions as string[]).includes(p));
    await audit(actor, {
      action: "permissions_changed",
      module: "admins",
      recordId: String(admin._id),
      summary: `Changed permissions of ${admin.name}: ${added.length} added, ${removed.length} removed`,
      before: { permissions: before },
      after: { permissions },
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Permissions saved. They apply immediately." };
  });
}

export async function setAdminStatusAction(id: string, status: "active" | "suspended"): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireSuperAdmin();
    if (status !== "active" && status !== "suspended") throw new UserError("Invalid status.");
    const admin = await findAdmin(id);
    if (isProtectedDemoEmail(admin.email)) throw new UserError("The demo admin account is locked on this demo website.");
    const before = admin.status;
    admin.status = status;
    await admin.save();
    if (status !== "active") await revokeAllSessions(id);
    await audit(actor, { action: `status_${status}`, module: "admins", recordId: id, summary: `${admin.name}: ${before} → ${status}`, before: { status: before }, after: { status } });
    revalidatePath("/", "layout");
    return { ok: true, message: status === "active" ? "Admin can sign in again" : "Admin blocked and signed out" };
  });
}

export async function deleteAdminAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireSuperAdmin();
    const admin = await findAdmin(id);
    if (isProtectedDemoEmail(admin.email)) throw new UserError("The demo admin account cannot be deleted on this demo website.");
    await revokeAllSessions(id);
    await admin.deleteOne();
    await audit(actor, { action: "delete", module: "admins", recordId: id, summary: `Deleted admin ${admin.name}`, before: { email: admin.email, permissions: admin.permissions } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Admin deleted" };
  });
}
