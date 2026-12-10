import type { Metadata } from "next";
import Link from "next/link";
import mongoose from "mongoose";
import { GitCompare } from "lucide-react";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/catalog";
import { PUBLIC_PRODUCT, productsByIds } from "@/services/catalog";
import { EmptyState, Price, ProductImage, Stars } from "@/components/shared/misc";
import { CompareLoader } from "@/components/store/client-bits";
import { QuickAddButton } from "@/components/store/client-bits";

export const metadata: Metadata = { title: "Compare products", robots: { index: false } };

export default async function ComparePage({ searchParams }: PageProps<"/compare">) {
  const sp = await searchParams;
  const ids = String(sp.ids ?? "")
    .split(",")
    .filter((x) => mongoose.isValidObjectId(x))
    .slice(0, 4);
  if (!ids.length) {
    return (
      <div className="container-x py-10">
        <CompareLoader />
        <EmptyState icon={GitCompare} title="Nothing to compare yet" description="Tap “Compare” on up to 4 product pages to see them side by side." action={<Link href="/products" className="rounded-full bg-navy px-5 py-2 text-sm text-white">Browse products</Link>} />
      </div>
    );
  }
  await connectDB();
  const [cards, docs] = await Promise.all([
    productsByIds(ids, 4),
    Product.find({ _id: { $in: ids }, ...PUBLIC_PRODUCT }).populate<{ brand: { name: string } | null }>("brand", "name").populate<{ category: { name: string } | null }>("category", "name").lean(),
  ]);
  const keys = [...new Set(docs.flatMap((d) => (d.specifications ?? []).map((s) => s.key)))].filter((k): k is string => !!k);
  const ordered = cards.map((c) => ({ card: c, doc: docs.find((d) => String(d._id) === c.id)! })).filter((x) => x.doc);
  return (
    <div className="container-x py-6">
      <h1 className="mb-5 text-2xl font-bold text-navy">Compare products</h1>
      <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-navy/8">
        <table className="w-full min-w-[640px] text-sm">
          <tbody>
            <tr className="border-b">
              <th className="w-40 p-4 text-left align-top text-muted-foreground">Product</th>
              {ordered.map(({ card }) => (
                <td key={card.id} className="p-4 align-top">
                  <Link href={`/products/${card.slug}`} className="block">
                    <div className="mb-2 aspect-square w-32 rounded-lg bg-surface p-2">
                      <ProductImage src={card.image} alt={card.name} />
                    </div>
                    <span className="font-medium hover:text-brand">{card.name}</span>
                  </Link>
                </td>
              ))}
            </tr>
            <Row label="Price">
              {ordered.map(({ card }) => (
                <td key={card.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Price final={card.finalPrice} original={card.regularPrice} size="sm" />
                    <QuickAddButton productId={card.id} slug={card.slug} disabled={!card.inStock} />
                  </div>
                </td>
              ))}
            </Row>
            <Row label="Brand">{ordered.map(({ card, doc }) => <td key={card.id} className="p-4">{doc.brand?.name ?? "—"}</td>)}</Row>
            <Row label="Category">{ordered.map(({ card, doc }) => <td key={card.id} className="p-4">{doc.category?.name ?? "—"}</td>)}</Row>
            <Row label="Rating">
              {ordered.map(({ card }) => (
                <td key={card.id} className="p-4">
                  {card.ratingCount ? <><Stars value={card.rating} /> ({card.ratingCount})</> : "—"}
                </td>
              ))}
            </Row>
            <Row label="Availability">{ordered.map(({ card }) => <td key={card.id} className="p-4">{card.inStock ? "In stock" : "Out of stock"}</td>)}</Row>
            <Row label="Warranty">{ordered.map(({ card, doc }) => <td key={card.id} className="p-4">{doc.warranty ?? "—"}</td>)}</Row>
            {keys.map((k) => (
              <Row key={k} label={k}>
                {ordered.map(({ card, doc }) => (
                  <td key={card.id} className="p-4">{doc.specifications?.find((s) => s.key === k)?.value ?? "—"}</td>
                ))}
              </Row>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-b last:border-0 odd:bg-surface/50">
      <th className="p-4 text-left font-medium text-muted-foreground">{label}</th>
      {children}
    </tr>
  );
}
