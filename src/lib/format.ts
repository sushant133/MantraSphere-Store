export function formatNPR(amount: number | null | undefined): string {
  const n = Number(amount ?? 0);
  // Nepali/Indian digit grouping (1,00,000) with "Rs." prefix.
  return "Rs. " + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function slugify(input: string): string {
  return input
    .toString()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDate(d: Date | string | null | undefined, withTime = false): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Kathmandu",
  }).format(date);
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function discountPercent(original: number, final: number): number {
  if (!original || final >= original) return 0;
  return Math.round(((original - final) / original) * 100);
}

/** Convert a datetime-local input value (Nepal time) to a Date. */
export function parseLocalDateTime(value: string | null | undefined): Date | null {
  if (!value) return null;
  // datetime-local has no zone; treat as Asia/Kathmandu (UTC+05:45).
  const d = new Date(value.length === 16 ? `${value}:00+05:45` : value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format a Date for a datetime-local input in Nepal time. */
export function toLocalDateTimeInput(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  const shifted = new Date(date.getTime() + (5 * 60 + 45) * 60000);
  return shifted.toISOString().slice(0, 16);
}

export function toId(v: unknown): string {
  return v == null ? "" : String(v);
}

export function isWithinDays(d: Date | string, days: number): boolean {
  return Date.now() - new Date(d).getTime() < days * 86400_000;
}
