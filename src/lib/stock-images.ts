/**
 * Free (CC0 / public domain) photos bundled in public/stock, one per seeded category slug.
 * Shown only while a category or product has no uploaded image. Sources: PHOTO-CREDITS.md.
 */
const DIR = "/stock/";
export const STOCK_SLUGS: ReadonlySet<string> = new Set([
  "electronics", "televisions", "audio-and-speakers", "mobile-accessories", "computer-accessories",
  "electrical-equipment", "switches-and-sockets", "wires-and-cables", "stabilizers-and-inverters", "fans",
  "home-appliances", "refrigerators", "washing-machines", "water-heaters-and-geysers", "irons-and-garment-care", "vacuum-cleaners",
  "kitchen-appliances", "rice-cookers", "mixer-grinders", "electric-kettles", "induction-cooktops", "microwave-ovens",
  "utensils-and-cookware", "pressure-cookers", "non-stick-cookware", "stainless-steel-utensils",
  "kitchen-accessories", "storage-containers", "knives-and-tools", "water-bottles-and-flasks",
  "lighting", "led-bulbs", "tube-lights", "emergency-lights",
  "household-products", "cleaning-supplies", "home-organization",
]);

export const isStockImage = (url?: string | null) => !!url?.startsWith(DIR);

/** The uploaded image, or a stock photo for the closest category. Pass slugs from most to least specific. */
export function imageOrStock(uploaded: string | null | undefined, slugs: (string | undefined)[]): string | undefined {
  if (uploaded) return uploaded;
  const slug = slugs.find((s) => s && STOCK_SLUGS.has(s));
  return slug && `${DIR}${slug}.webp`;
}
