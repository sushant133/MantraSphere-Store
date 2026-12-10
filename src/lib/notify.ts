import "server-only";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/system";
import type { ModuleKey } from "@/lib/permissions";

/** In-dashboard notification for staff who can view `module`. */
export async function notifyStaff(module: ModuleKey, type: string, title: string, message?: string, link?: string) {
  try {
    await connectDB();
    await Notification.create({ audience: "staff", module, type, title, message, link });
  } catch (e) {
    console.error("[notify] failed", e);
  }
}

export async function notifyCustomer(userId: string, type: string, title: string, message?: string, link?: string) {
  try {
    await connectDB();
    await Notification.create({ audience: "customer", user: userId, type, title, message, link });
  } catch (e) {
    console.error("[notify] failed", e);
  }
}
