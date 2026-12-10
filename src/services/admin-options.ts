import "server-only";
import { connectDB } from "@/lib/db";
import { Brand, Product } from "@/models/catalog";
import { getCategoryTree, type CategoryNode } from "./catalog";

export async function categoryOptions() {
  const tree = await getCategoryTree(true);
  const out: { value: string; label: string }[] = [];
  const walk = (nodes: CategoryNode[], depth: number) => {
    for (const n of nodes) {
      out.push({ value: n.id, label: `${"— ".repeat(depth)}${n.name}` });
      walk(n.children, depth + 1);
    }
  };
  walk(tree, 0);
  return out;
}

export async function brandOptions() {
  await connectDB();
  const brands = await Brand.find().sort({ name: 1 }).select("name").lean();
  return brands.map((b) => ({ value: String(b._id), label: b.name }));
}

export async function productOptions() {
  await connectDB();
  const ps = await Product.find().sort({ name: 1 }).select("name sku variants._id variants.color variants.size hasVariants").limit(2000).lean();
  return ps.map((p) => ({
    value: String(p._id),
    label: `${p.name} (${p.sku})`,
    variants: p.hasVariants ? p.variants.map((v) => ({ value: String(v._id), label: [v.color, v.size].filter(Boolean).join(" / ") })) : [],
  }));
}

export async function flashProductOptions() {
  await connectDB();
  const ps = await Product.find({ status: "published", isActive: true }).select("name sku sellingPrice discountPrice").sort({ name: 1 }).limit(2000).lean();
  return ps.map((p) => ({ value: String(p._id), label: `${p.name} (${p.sku})`, price: p.discountPrice && p.discountPrice < p.sellingPrice ? p.discountPrice : p.sellingPrice }));
}
