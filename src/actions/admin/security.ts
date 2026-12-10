"use server";

import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { User, Role } from "@/models/user";
import { requirePermission } from "@/lib/auth/guards";
import { hashPassword, revokeAllSessions } from "@/lib/auth/session";
import { runAction, formToObject, UserError, assertObjectId, type ActionResult } from "@/lib/action";
import { adminSchema, roleSchema } from "@/lib/validations";
import { sanitizePermissions, escalations, effectivePermissions } from "@/lib/permissions";
import { slugify } from "@/lib/format";
import { audit } from "@/lib/audit";
import { sendEmail, appUrl } from "@/lib/email";
import { isProtectedDemoEmail } from "@/lib/demo";

/* ---------------------------------- Admins --------------------------------- */

export async function saveAdminAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("admins", id ? "edit" : "create");
    const data = adminSchema.parse(raw);
    await connectDB();

    const permissions = sanitizePermissions(data.permissions);
    let rolePerms: string[] = [];
    if (data.role) {
      const role = await Role.findById(data.role).lean();
      if (!role) throw new UserError("Selected role does not exist.");
      rolePerms = role.permissions;
    }
    // Privilege escalation guards (non super admins).
    if (!actor.isSuperAdmin) {
      if (id === actor.id) throw new UserError("You cannot change your own account or permissions.");
      const bad = escalations(actor, [...effectivePermissions(rolePerms, permissions)]);
      if (bad.length) throw new UserError(`You cannot grant permissions you don't have: ${bad.slice(0, 4).join(", ")}${bad.length > 4 ? "…" : ""}`);
    }

    if (id) {
      const target = await User.findById(id);
      if (!target || target.kind === "customer") throw new UserError("Admin not found.");
      if (target.kind === "super_admin") throw new UserError("The Super Admin account cannot be edited here.");
      if (isProtectedDemoEmail(target.email) && (data.password || data.email !== target.email || data.status !== "active")) {
        throw new UserError("The demo admin account's email, password and status are locked on this demo website.");
      }
      const before = { name: target.name, email: target.email, role: String(target.role ?? ""), permissions: target.permissions, status: target.status };
      target.set({ name: data.name, email: data.email, phone: data.phone, username: data.username, avatar: data.avatar, role: data.role ?? null, permissions, status: data.status });
      if (data.password) {
        target.passwordHash = await hashPassword(data.password);
        target.passwordChangedAt = new Date();
      }
      await target.save();
      if (data.status !== "active" || data.password) await revokeAllSessions(id);
      const permChanged = JSON.stringify(before.permissions) !== JSON.stringify(permissions) || before.role !== String(data.role ?? "");
      await audit(actor, {
        action: permChanged ? "permissions_changed" : "update",
        module: "admins",
        recordId: id,
        summary: `Updated admin ${data.name}${data.password ? " (password reset)" : ""}`,
        before,
        after: { name: data.name, email: data.email, role: data.role ?? "", permissions, status: data.status },
      });
      revalidatePath("/", "layout");
      return { ok: true, message: "Admin updated" };
    }

    if (!data.password) throw new UserError("Set an initial password for the new admin.");
    // kind is hard-coded: admins (even super admins) cannot create super admins from the UI.
    const user = await User.create({
      kind: "admin",
      name: data.name,
      email: data.email,
      phone: data.phone,
      username: data.username,
      avatar: data.avatar,
      role: data.role,
      permissions,
      status: data.status,
      passwordHash: await hashPassword(data.password),
      createdBy: actor.id,
    });
    await audit(actor, { action: "create", module: "admins", recordId: String(user._id), summary: `Created admin ${data.name}`, after: { email: data.email, role: data.role, permissions } });
    await sendEmail(data.email, "Your MantraSphere admin account", [
      `Hi ${data.name},`,
      "An admin account has been created for you on MantraSphere Mart. Your administrator will share your initial password separately. Please change it after your first sign-in.",
    ], { label: "Sign in", url: appUrl("/admin/login") });
    return { ok: true, message: "Admin created", redirect: `../admins/${user._id}` };
  });
}

export async function setAdminStatusAction(id: string, status: "active" | "inactive" | "suspended"): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("admins", "edit");
    assertObjectId(id);
    if (!["active", "inactive", "suspended"].includes(status)) throw new UserError("Invalid status.");
    if (id === actor.id) throw new UserError("You cannot change your own status.");
    await connectDB();
    const target = await User.findOne({ _id: id, kind: "admin" });
    if (!target) throw new UserError("Admin not found.");
    if (isProtectedDemoEmail(target.email)) throw new UserError("The demo admin account is locked on this demo website.");
    const before = target.status;
    target.status = status;
    await target.save();
    if (status !== "active") await revokeAllSessions(id);
    await audit(actor, { action: `status_${status}`, module: "admins", recordId: id, summary: `${target.name}: ${before} → ${status}`, before: { status: before }, after: { status } });
    revalidatePath("/", "layout");
    return { ok: true, message: `Admin ${status === "active" ? "activated" : status}` };
  });
}

export async function deleteAdminAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("admins", "delete");
    assertObjectId(id);
    if (id === actor.id) throw new UserError("You cannot delete your own account.");
    await connectDB();
    const target = await User.findOne({ _id: id, kind: "admin" });
    if (!target) throw new UserError("Admin not found.");
    if (isProtectedDemoEmail(target.email)) throw new UserError("The demo admin account cannot be deleted on this demo website.");
    await revokeAllSessions(id);
    await target.deleteOne();
    await audit(actor, { action: "delete", module: "admins", recordId: id, summary: `Deleted admin ${target.name}`, before: { email: target.email, permissions: target.permissions } });
    return { ok: true, message: "Admin deleted", redirect: "../admins" };
  });
}

/* ----------------------------------- Roles --------------------------------- */

export async function saveRoleAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const id = typeof raw.id === "string" && raw.id ? assertObjectId(raw.id) : null;
    const actor = await requirePermission("roles", id ? "edit" : "create");
    const data = roleSchema.parse(raw);
    const permissions = sanitizePermissions(data.permissions);
    if (!actor.isSuperAdmin) {
      const bad = escalations(actor, permissions);
      if (bad.length) throw new UserError(`You cannot grant permissions you don't have: ${bad.slice(0, 4).join(", ")}`);
    }
    await connectDB();
    if (id) {
      const role = await Role.findById(id);
      if (!role) throw new UserError("Role not found.");
      if (!actor.isSuperAdmin) {
        // An admin may not edit the role they themselves hold (no self-escalation).
        const self = await User.findById(actor.id).select("role").lean();
        if (self?.role && String(self.role) === id) throw new UserError("You cannot edit your own role.");
      }
      const before = { name: role.name, permissions: role.permissions };
      role.set({ name: data.name, description: data.description, permissions });
      await role.save();
      await audit(actor, { action: "permissions_changed", module: "roles", recordId: id, summary: `Updated role ${data.name}`, before, after: { name: data.name, permissions } });
      revalidatePath("/", "layout");
      return { ok: true, message: "Role saved" };
    }
    let slug = slugify(data.name) || "role";
    if (await Role.exists({ slug })) slug = `${slug}-${Date.now().toString(36)}`;
    const role = await Role.create({ name: data.name, slug, description: data.description, permissions, createdBy: actor.id });
    await audit(actor, { action: "create", module: "roles", recordId: String(role._id), summary: `Created role ${data.name}`, after: { permissions } });
    return { ok: true, message: "Role created", redirect: `../roles/${role._id}` };
  });
}

export async function duplicateRoleAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("roles", "create");
    assertObjectId(id);
    await connectDB();
    const role = await Role.findById(id).lean();
    if (!role) throw new UserError("Role not found.");
    if (!actor.isSuperAdmin && escalations(actor, role.permissions).length) throw new UserError("You cannot duplicate a role with permissions you don't have.");
    const copy = await Role.create({ name: `${role.name} (copy)`, slug: `${role.slug}-copy-${Date.now().toString(36)}`, description: role.description, permissions: role.permissions, createdBy: actor.id });
    await audit(actor, { action: "duplicate", module: "roles", recordId: String(copy._id), summary: `Duplicated role ${role.name}` });
    return { ok: true, message: "Role duplicated", redirect: `../roles/${copy._id}` };
  });
}

export async function deleteRoleAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePermission("roles", "delete");
    assertObjectId(id);
    await connectDB();
    const role = await Role.findById(id);
    if (!role) throw new UserError("Role not found.");
    const inUse = await User.countDocuments({ role: id });
    if (inUse) throw new UserError(`This role is assigned to ${inUse} admin(s). Reassign them first.`);
    await role.deleteOne();
    await audit(actor, { action: "delete", module: "roles", recordId: id, summary: `Deleted role ${role.name}`, before: { permissions: role.permissions } });
    return { ok: true, message: "Role deleted", redirect: "../roles" };
  });
}
