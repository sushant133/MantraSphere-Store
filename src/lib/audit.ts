import "server-only";
import { connectDB } from "@/lib/db";
import { AuditLog } from "@/models/system";
import { requestMeta, type StaffSession } from "@/lib/auth/session";

const REDACT = new Set(["passwordHash", "password", "passwordResetTokenHash", "token"]);

function clean(v: unknown): unknown {
  if (v == null) return v;
  const json = JSON.parse(JSON.stringify(v));
  if (json && typeof json === "object" && !Array.isArray(json)) {
    for (const k of Object.keys(json)) if (REDACT.has(k)) json[k] = "[redacted]";
  }
  return json;
}

export async function audit(
  actor: Pick<StaffSession, "id" | "name" | "roleName"> | null,
  entry: { action: string; module: string; recordId?: string; summary?: string; before?: unknown; after?: unknown },
) {
  try {
    await connectDB();
    const meta = await requestMeta();
    await AuditLog.create({
      actor: actor?.id,
      actorName: actor?.name,
      actorRole: actor?.roleName,
      ...entry,
      before: clean(entry.before),
      after: clean(entry.after),
      ...meta,
    });
  } catch (e) {
    console.error("[audit] failed to write", e);
  }
}
