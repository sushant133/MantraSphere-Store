/** Pure helpers for contact and social settings (shared by server validation, pages and tests). */

export const SOCIAL_PLATFORMS = [
  { key: "facebook", label: "Facebook", hosts: ["facebook.com", "fb.com"] },
  { key: "instagram", label: "Instagram", hosts: ["instagram.com"] },
  { key: "tiktok", label: "TikTok", hosts: ["tiktok.com"] },
  { key: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { key: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
] as const;
export type SocialKey = (typeof SOCIAL_PLATFORMS)[number]["key"];

function httpsUrl(value: string): URL | null {
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** An https URL on the platform's own domain (or a subdomain of it). */
export function isSocialUrl(platform: SocialKey, value: string): boolean {
  const host = httpsUrl(value)?.hostname.toLowerCase();
  const hosts: readonly string[] = SOCIAL_PLATFORMS.find((p) => p.key === platform)!.hosts;
  return !!host && hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

/** wa.me link for a phone number. Ten-digit Nepali mobiles get the +977 country code. */
export function whatsappUrl(value: string | null | undefined): string | null {
  let digits = (value ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (/^9[78]\d{8}$/.test(digits)) digits = `977${digits}`;
  return /^[1-9]\d{9,14}$/.test(digits) ? `https://wa.me/${digits}` : null;
}

export const telUrl = (value: string) => `tel:${value.replace(/[^\d+]/g, "")}`;

/** Accepts the Google Maps "Embed a map" URL, or the whole <iframe> snippet, and returns only a safe embed URL. */
export function parseMapEmbed(value: string): string | null {
  const src = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(value)?.[1]?.replace(/&amp;/g, "&") ?? value.trim();
  const u = httpsUrl(src);
  return u && /^(www|maps)\.google\.com$/.test(u.hostname) && u.pathname.startsWith("/maps/embed") ? u.toString() : null;
}

export function isGoogleMapsUrl(value: string): boolean {
  const u = httpsUrl(value);
  if (!u) return false;
  return u.hostname === "maps.app.goo.gl" || u.hostname === "maps.google.com" || (/^(www\.)?google\.com$/.test(u.hostname) && u.pathname.startsWith("/maps"));
}

export const INQUIRY_CATEGORIES = [
  { value: "general", label: "General Inquiry" },
  { value: "order", label: "Order Issue" },
  { value: "product", label: "Product Information" },
  { value: "payment", label: "Payment Issue" },
  { value: "return", label: "Return/Refund" },
  { value: "technical", label: "Technical Support" },
  { value: "other", label: "Other" },
] as const;
export const INQUIRY_CATEGORY_VALUES = INQUIRY_CATEGORIES.map((c) => c.value);
export const inquiryCategoryLabel = (v: string) => INQUIRY_CATEGORIES.find((c) => c.value === v)?.label ?? v;

export const INQUIRY_STATUSES = ["new", "in_progress", "resolved"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
