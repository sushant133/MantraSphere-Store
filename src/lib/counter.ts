import "server-only";
import type { ClientSession } from "mongoose";
import { Counter } from "@/models/order";

/** Atomic, gap-free-per-transaction sequence (e.g. order and invoice numbers). */
export async function nextSequence(name: string, session?: ClientSession): Promise<number> {
  const doc = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", session },
  ).lean();
  return doc!.seq;
}

export async function nextOrderNumber(session?: ClientSession): Promise<string> {
  const seq = await nextSequence("order", session);
  return `MS${new Date().getFullYear().toString().slice(2)}${String(seq).padStart(6, "0")}`;
}

/** Invoice numbers restart per Nepali fiscal year label supplied by caller. */
export async function nextInvoiceNumber(fiscalYear: string, session?: ClientSession): Promise<string> {
  const seq = await nextSequence(`invoice-${fiscalYear}`, session);
  return `INV-${fiscalYear}-${String(seq).padStart(5, "0")}`;
}

/**
 * Approximate Nepali fiscal year (starts ~16 July / Shrawan 1) in AD form, e.g.
 * "2025-26". Accurate BS conversion can be swapped in if required by the auditor.
 */
export function fiscalYearLabel(d = new Date()): string {
  const y = d.getUTCFullYear();
  const startsThisYear = d.getUTCMonth() > 6 || (d.getUTCMonth() === 6 && d.getUTCDate() >= 16);
  const start = startsThisYear ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
