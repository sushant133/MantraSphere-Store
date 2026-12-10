import "server-only";
import { z } from "zod";
import mongoose from "mongoose";
import { AuthError } from "@/lib/auth/guards";
import { RateLimitError } from "@/lib/rate-limit";

export type ActionResult<T = unknown> =
  | { ok: true; message?: string; data?: T; redirect?: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

import { UserError } from "./errors";
export { UserError };

/**
 * Wraps a server action body: converts thrown auth/validation/domain errors into
 * a serializable ActionResult so forms can show them. Unknown errors are logged
 * and reported generically (never leaking internals to the client).
 */
export async function runAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (err) {
    // Let Next.js redirect()/notFound() propagate.
    if (err && typeof err === "object" && "digest" in err && String((err as { digest: unknown }).digest).startsWith("NEXT_")) {
      throw err;
    }
    if (err instanceof AuthError || err instanceof UserError || err instanceof RateLimitError) {
      return { ok: false, message: err.message };
    }
    if (err instanceof z.ZodError) {
      return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(err) };
    }
    if (err instanceof mongoose.Error.ValidationError) {
      return { ok: false, message: Object.values(err.errors)[0]?.message ?? "Invalid data." };
    }
    if (err && typeof err === "object" && (err as { code?: number }).code === 11000) {
      const key = Object.keys((err as { keyValue?: object }).keyValue ?? {})[0] ?? "value";
      return { ok: false, message: `That ${key} is already in use.` };
    }
    console.error("[action error]", err);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}

export function zodFieldErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/** Convert FormData to a plain object; repeated keys become arrays. */
export function formToObject(fd: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    const val = typeof v === "string" ? v : v;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      ((obj[key] as unknown[]) ??= []).push(val);
    } else if (k in obj) {
      const cur = obj[k];
      obj[k] = Array.isArray(cur) ? [...cur, val] : [cur, val];
    } else {
      obj[k] = val;
    }
  }
  return obj;
}

export function isObjectId(v: unknown): v is string {
  return typeof v === "string" && mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(v);
}

export function assertObjectId(v: unknown, label = "id"): string {
  if (!isObjectId(v)) throw new UserError(`Invalid ${label}.`);
  return v;
}
