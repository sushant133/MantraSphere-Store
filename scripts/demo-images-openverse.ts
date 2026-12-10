/**
 * Demo images WITHOUT an API key, via Openverse (https://api.openverse.org — WordPress's
 * official open-licence image API). Only CC0 / public-domain images are used, so no
 * attribution is required. Items are processed one by one with a pause between requests.
 *
 *   npx tsx scripts/demo-images-openverse.ts plan    # find candidates → .devdb/images-plan.json
 *   npx tsx scripts/demo-images-openverse.ts sheet   # build preview sheets → .devdb/sheets/*.png (review picks)
 *   npx tsx scripts/demo-images-openverse.ts apply   # upload picked images to Cloudinary + save on products/categories
 *
 * Edit "pick" (candidate indexes) or "query" in the plan file to change a choice; re-run
 * `plan --only <key>` to re-search one item.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import sharp, { type OverlayOptions } from "sharp";
import { v2 as cloudinary } from "cloudinary";
import { Product, Category } from "../src/models/catalog";
import { CATEGORY_QUERIES, productQuery } from "./demo-image-queries";

const DIR = ".devdb";
const PLAN = path.join(DIR, "images-plan.json");
const UA = "MantraSphereStore-demo/1.0";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Candidate = { id: string; url: string; thumb: string; title: string; license: string; source: string; w: number; h: number };
type Item = { type: "category" | "product"; key: string; name: string; query: string; candidates: Candidate[]; pick: number[] };

const BAD = /illustrat|clipart|clip art|vector|png|drawing|cartoon|icon|toy|miniature|re-ment|doll|lego|logo|diagram|sketch|vintage ad|advert|patent|poster|painting|engraving/i;

/** Try the full query, then simpler fallbacks (last two words, last word) until something is found. */
async function searchWithFallback(query: string): Promise<Candidate[]> {
  const words = query.split(/s+/);
  const tries = [...new Set([query, words.slice(-2).join(" "), words.at(-1)!])];
  for (const q of tries) {
    const found = await searchOpenverse(q);
    if (found.length) return found;
    await sleep(2500);
  }
  return [];
}

async function searchOpenverse(query: string): Promise<Candidate[]> {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&license=cc0,pdm&page_size=30&mature=false`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status === 429) {
      await sleep(30000);
      continue;
    }
    if (!res.ok) throw new Error(`Openverse ${res.status}`);
    const j = (await res.json()) as { results: { id: string; url: string; thumbnail: string; title?: string; license: string; source: string; width?: number; height?: number }[] };
    return j.results
      .filter((r) => !BAD.test(r.title ?? "") && (r.width ?? 0) >= 700 && (r.height ?? 0) >= 500)
      .slice(0, 6)
      .map((r) => ({ id: r.id, url: r.url, thumb: r.thumbnail, title: r.title ?? "", license: r.license, source: r.source, w: r.width ?? 0, h: r.height ?? 0 }));
  }
  throw new Error("Openverse rate limited");
}

async function plan() {
  const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
  await mongoose.connect(process.env.MONGODB_URI!);
  const cats = await Category.find().sort({ parent: 1, order: 1 }).lean();
  const prods = await Product.find().populate<{ category: { slug: string } | null }>("category", "slug").sort({ name: 1 }).lean();
  await mongoose.disconnect();
  const existing: Item[] = fs.existsSync(PLAN) ? JSON.parse(fs.readFileSync(PLAN, "utf8")).items : [];
  const items: Item[] = [
    ...cats.map((c) => ({ type: "category" as const, key: c.slug, name: c.name, query: CATEGORY_QUERIES[c.slug] ?? c.name })),
    ...prods.map((p) => ({ type: "product" as const, key: p.sku, name: p.name, query: productQuery(p.name, p.category?.slug ?? "") })),
  ].map((base) => {
    const prev = existing.find((e) => e.key === base.key);
    return prev ? { ...prev, name: base.name } : { ...base, candidates: [], pick: [] };
  });
  for (const it of items) {
    if (only ? it.key !== only : it.candidates.length) continue; // resume / single re-search
    try {
      it.candidates = await searchWithFallback(it.query);
      it.pick = it.candidates.length ? (it.type === "product" ? [0, 1].filter((i) => i < it.candidates.length) : [0]) : [];
      console.log(`${it.type} ${it.key}: ${it.candidates.length} candidate(s) for "${it.query}"`);
    } catch (e) {
      console.warn(`${it.key}: ${(e as Error).message}`);
    }
    fs.writeFileSync(PLAN, JSON.stringify({ items }, null, 2));
    await sleep(6000); // one by one, gentle on the free anonymous rate limit
  }
  console.log(`Plan saved: ${PLAN}`);
}

async function thumb(c: Candidate, size: number): Promise<Buffer> {
  const cache = path.join(DIR, "thumbs", `${c.id}.jpg`);
  if (!fs.existsSync(cache)) {
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    const res = await fetch(c.thumb, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`thumb ${res.status}`);
    fs.writeFileSync(cache, Buffer.from(await res.arrayBuffer()));
    await sleep(400);
  }
  return sharp(cache).resize(size, size, { fit: "contain", background: "#ffffff" }).jpeg().toBuffer();
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

async function sheet() {
  const { items } = JSON.parse(fs.readFileSync(PLAN, "utf8")) as { items: Item[] };
  const T = 150, PAD = 6, LABEL = 170, COLS = 6, PER = 10;
  fs.mkdirSync(path.join(DIR, "sheets"), { recursive: true });
  for (let s = 0; s * PER < items.length; s++) {
    const chunk = items.slice(s * PER, s * PER + PER);
    const W = LABEL + COLS * (T + PAD), H = chunk.length * (T + PAD);
    const layers: OverlayOptions[] = [];
    for (const [row, it] of chunk.entries()) {
      const y = row * (T + PAD);
      layers.push({ input: Buffer.from(`<svg width="${LABEL}" height="${T}"><text x="4" y="20" font-size="13" font-family="Arial" font-weight="bold">${esc(it.key)}</text><text x="4" y="40" font-size="11" font-family="Arial">${esc(it.name.slice(0, 26))}</text><text x="4" y="58" font-size="11" font-family="Arial" fill="#666">${esc(it.query.slice(0, 26))}</text></svg>`), left: 0, top: y });
      for (const [i, c] of it.candidates.slice(0, COLS).entries()) {
        try {
          const img = await thumb(c, T);
          const picked = it.pick.includes(i);
          layers.push({ input: img, left: LABEL + i * (T + PAD), top: y });
          layers.push({ input: Buffer.from(`<svg width="${T}" height="${T}"><rect x="1" y="1" width="${T - 2}" height="${T - 2}" fill="none" stroke="${picked ? "#ff6a13" : "#ddd"}" stroke-width="${picked ? 5 : 1}"/><rect x="0" y="0" width="22" height="18" fill="#0b1f4b"/><text x="6" y="14" font-size="12" font-family="Arial" fill="#fff">${i}</text></svg>`), left: LABEL + i * (T + PAD), top: y });
        } catch {
          /* skip broken thumb */
        }
      }
    }
    const out = path.join(DIR, "sheets", `sheet-${String(s + 1).padStart(2, "0")}.png`);
    await sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } }).composite(layers).png().toFile(out);
    console.log(out);
  }
}

async function apply() {
  const { items } = JSON.parse(fs.readFileSync(PLAN, "utf8")) as { items: Item[] };
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
  await mongoose.connect(process.env.MONGODB_URI!);
  const square = (publicId: string, version: number) =>
    cloudinary.url(publicId, { secure: true, version, transformation: [{ width: 800, height: 800, crop: "pad", background: "white" }, { quality: "auto", fetch_format: "auto" }] });
  let done = 0;
  for (const it of items) {
    const chosen = it.pick.map((i) => it.candidates[i]).filter(Boolean);
    if (!chosen.length) {
      console.warn(`skip ${it.key} (no pick)`);
      continue;
    }
    try {
      const urls: string[] = [];
      for (const [i, c] of chosen.entries()) {
        const up = await cloudinary.uploader.upload(c.url, { folder: "mantrasphere/demo", public_id: `${it.type}-${it.key.toLowerCase()}-${i + 1}`, overwrite: true, resource_type: "image" });
        urls.push(square(up.public_id, up.version));
      }
      if (it.type === "category") await Category.updateOne({ slug: it.key }, { image: urls[0] });
      else await Product.updateOne({ sku: it.key }, { images: urls.map((url) => ({ url, alt: it.name })) });
      done++;
      console.log(`${it.type} ${it.key} ✓ (${urls.length})`);
    } catch (e) {
      console.warn(`${it.key}: ${(e as Error).message}`);
    }
  }
  await mongoose.disconnect();
  console.log(`Applied images to ${done} item(s).`);
}

const mode = process.argv[2];
(mode === "plan" ? plan() : mode === "sheet" ? sheet() : mode === "apply" ? apply() : Promise.reject(new Error("mode: plan | sheet | apply"))).catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
