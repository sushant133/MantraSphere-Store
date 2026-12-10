/**
 * Demo images: finds a relevant free stock photo for every product and category,
 * copies it into YOUR Cloudinary account (folder mantrasphere/demo), and saves the
 * Cloudinary URL on the product/category. Temporary assets for the demo website.
 *
 *   npx tsx scripts/demo-images.ts            # only items without images
 *   npx tsx scripts/demo-images.ts --force    # replace existing images too
 *
 * Needs ONE of these free keys in .env.local (official APIs, no scraping):
 *   PEXELS_API_KEY        https://www.pexels.com/api/           (recommended; 200 req/h)
 *   UNSPLASH_ACCESS_KEY   https://unsplash.com/developers       (50 req/h in demo mode)
 * plus the CLOUDINARY_* variables.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { Product, Category } from "../src/models/catalog";

const force = process.argv.includes("--force");
const PEXELS = process.env.PEXELS_API_KEY;
const UNSPLASH = process.env.UNSPLASH_ACCESS_KEY;

import { CATEGORY_QUERIES, productQuery } from "./demo-image-queries";

type Found = { url: string; credit: string };

async function search(query: string, count: number): Promise<Found[]> {
  if (PEXELS) {
    const res = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${count + 3}&orientation=square`, { headers: { Authorization: PEXELS } });
    if (!res.ok) throw new Error(`Pexels ${res.status}`);
    const j = (await res.json()) as { photos: { src: { large2x: string }; photographer: string; url: string }[] };
    return j.photos.slice(0, count).map((p) => ({ url: p.src.large2x, credit: `${p.photographer} (Pexels)` }));
  }
  const res = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${count + 3}&content_filter=high`, { headers: { Authorization: `Client-ID ${UNSPLASH}` } });
  if (!res.ok) throw new Error(`Unsplash ${res.status}`);
  const j = (await res.json()) as { results: { urls: { regular: string }; user: { name: string }; premium?: boolean; links: { download_location: string } }[] };
  const free = j.results.filter((r) => !r.premium).slice(0, count);
  // Unsplash API guidelines: trigger the download endpoint when a photo is used.
  await Promise.all(free.map((r) => fetch(`${r.links.download_location}&client_id=${UNSPLASH}`).catch(() => null)));
  return free.map((r) => ({ url: r.urls.regular, credit: `${r.user.name} (Unsplash)` }));
}

/** Copy into Cloudinary and return a consistent 800×800 padded URL. */
async function toCloudinary(src: string, publicId: string): Promise<string> {
  const up = await cloudinary.uploader.upload(src, { folder: "mantrasphere/demo", public_id: publicId, overwrite: true, resource_type: "image" });
  return cloudinary.url(up.public_id, { secure: true, version: up.version, transformation: [{ width: 800, height: 800, crop: "pad", background: "white" }, { quality: "auto", fetch_format: "auto" }] });
}

async function main() {
  if (!PEXELS && !UNSPLASH) throw new Error("Set PEXELS_API_KEY (recommended) or UNSPLASH_ACCESS_KEY in .env.local first.");
  if (!process.env.CLOUDINARY_CLOUD_NAME) throw new Error("Cloudinary is not configured.");
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
  await mongoose.connect(process.env.MONGODB_URI!);

  const cats = await Category.find(force ? {} : { $or: [{ image: null }, { image: "" }, { image: { $exists: false } }] });
  let ok = 0;
  for (const c of cats) {
    try {
      const [hit] = await search(CATEGORY_QUERIES[c.slug] ?? c.name, 1);
      if (!hit) { console.warn(`  no image for category ${c.slug}`); continue; }
      c.image = await toCloudinary(hit.url, `category-${c.slug}`);
      await c.save();
      ok++;
      console.log(`category ${c.slug} ← ${hit.credit}`);
    } catch (e) { console.warn(`  category ${c.slug}: ${(e as Error).message}`); }
  }

  const prods = await Product.find(force ? {} : { "images.0": { $exists: false } }).populate<{ category: { slug: string } | null }>("category", "slug");
  for (const p of prods) {
    try {
      const hits = await search(productQuery(p.name, p.category?.slug ?? ""), 3);
      if (!hits.length) { console.warn(`  no image for ${p.sku}`); continue; }
      const images = [];
      for (const [i, h] of hits.entries()) images.push({ url: await toCloudinary(h.url, `product-${p.sku.toLowerCase()}-${i + 1}`), alt: p.name });
      await Product.updateOne({ _id: p._id }, { images });
      ok++;
      console.log(`product ${p.sku} ${p.name} ← ${hits.map((h) => h.credit).join(", ")}`);
    } catch (e) { console.warn(`  product ${p.sku}: ${(e as Error).message}`); }
  }
  console.log(`Done: ${ok} item(s) updated (${cats.length} categories, ${prods.length} products considered).`);
  await mongoose.disconnect();
}
main().catch(async (e) => { console.error(e.message ?? e); await mongoose.disconnect(); process.exit(1); });
