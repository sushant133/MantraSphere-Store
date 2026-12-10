import "server-only";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/system";
import { MODULE_KEYS, hasPermission } from "@/lib/permissions";
import type { StaffSession } from "@/lib/auth/session";

/** Filter for notifications a staff member may see (by their module permissions). */
export function staffNotificationFilter(staff: StaffSession) {
  const modules = MODULE_KEYS.filter((m) => hasPermission(staff, m, "view"));
  return {
    audience: "staff" as const,
    $or: [{ user: new mongoose.Types.ObjectId(staff.id) }, staff.isSuperAdmin ? { user: null } : { user: null, module: { $in: modules } }],
  };
}

export async function unreadStaffCount(staff: StaffSession) {
  await connectDB();
  return Notification.countDocuments({ ...staffNotificationFilter(staff), readBy: { $ne: new mongoose.Types.ObjectId(staff.id) } });
}
