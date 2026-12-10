import "server-only";
import { connectDB } from "@/lib/db";
import { RateLimit } from "@/models/system";
import { requestMeta } from "@/lib/auth/session";

export class RateLimitError extends Error {}

/**
 * Fixed-window rate limiter backed by MongoDB (works across serverless
 * instances, unlike in-memory counters). Throws RateLimitError when exceeded.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number, identity?: string): Promise<void> {
  await connectDB();
  const id = identity ?? (await requestMeta()).ip;
  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `${bucket}:${id}:${windowStart}`;
  const doc = await RateLimit.findOneAndUpdate(
    { key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((windowStart + 1) * windowSeconds * 1000) } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  if (doc && doc.count > limit) {
    throw new RateLimitError("Too many attempts. Please wait a few minutes and try again.");
  }
}

/** Forgets earlier attempts, e.g. after a successful sign-in, so only failures count towards a lockout. */
export async function clearRateLimit(bucket: string, windowSeconds: number, identity: string): Promise<void> {
  await connectDB();
  await RateLimit.deleteOne({ key: `${bucket}:${identity}:${Math.floor(Date.now() / (windowSeconds * 1000))}` });
}
