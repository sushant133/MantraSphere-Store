import Link from "next/link";
import { SlidersHorizontal, SearchX } from "lucide-react";
import { listProducts, getCategoryTree, type ListParams } from "@/services/catalog";
import { ProductGrid } from "./product-card";
import { EmptyState, Pagination } from "@/components/shared/misc";
import { SortSelect } from "./sort-select";

type SP = Record<string, string | string[] | undefined>;

export function parseListParams(sp: SP): ListParams {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const many = (k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[]) : sp[k] ? String(sp[k]).split(",") : []);
  const n = (k: string) => {
    const v = one(k);
    return v && !Number.isNaN(Number(v)) ? Number(v) : undefined;
  };
  const sort = one("sort") as ListParams["sort"];
  const flag = one("flag") as ListParams["flag"];
  return {
    q: one("q"),
    brands: many("brand").slice(0, 20),
    minPrice: n("min"),
    maxPrice: n("max"),
    inStock: one("stock") === "1",
    onSale: one("onSale") === "1",
    rating: n("rating"),
    sort: ["relevance", "newest", "price_asc", "price_desc", "popular", "rating"].includes(sort ?? "") ? sort : undefined,
    flag: ["featured", "new", "best", "trending"].includes(flag ?? "") ? flag : undefined,
    page: Math.max(1, n("page") ?? 1),
  };
}

export async function ProductListing({
  basePath,
  searchParams,
  category,
  fixedBrand,
  title,
  description,
}: {
  basePath: string;
  searchParams: SP;
  category?: string;
  fixedBrand?: string;
  title?: string;
  description?: string;
}) {
  const params = parseListParams(searchParams);
  if (category) params.category = category;
  if (fixedBrand) params.brands = [fixedBrand];
  const [res, tree] = await Promise.all([listProducts(params), getCategoryTree()]);

  const qs = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (v != null && k !== "page") u.set(k, Array.isArray(v) ? v.join(",") : v);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === "") u.delete(k);
      else u.set(k, v);
    }
    const s = u.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  const heading = title ?? res.category?.name ?? (params.q ? `Results for “${params.q}”` : "All Products");
  const currentCat = res.category ? findWithChildren(tree, res.category.slug) : null;

  return (
    <div className="container-x py-6">
      <nav className="mb-3 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-brand">Home</Link> / <span className="text-foreground">{heading}</span>
      </nav>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy sm:text-3xl">{heading}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{description ?? res.category?.description ?? `${res.total} product${res.total === 1 ? "" : "s"}`}</p>
        </div>
        <SortSelect value={params.sort ?? (params.q ? "relevance" : "newest")} />
      </div>
      {currentCat && currentCat.children.length > 0 && (
        <div className="scrollbar-none mb-5 flex gap-2 overflow-x-auto">
          {currentCat.children.map((c) => (
            <Link key={c.id} href={`/category/${c.slug}`} className="shrink-0 rounded-full bg-white px-4 py-1.5 text-sm text-navy ring-1 ring-navy/10 hover:ring-brand">
              {c.name}
            </Link>
          ))}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <aside>
          <details className="group rounded-2xl bg-white p-4 ring-1 ring-navy/8 lg:open:block" open>
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-navy lg:hidden">
              <SlidersHorizontal className="size-4" /> Filters
            </summary>
            <form method="get" action={basePath} className="mt-3 space-y-5 text-sm lg:mt-0">
              {params.q && <input type="hidden" name="q" value={params.q} />}
              {params.sort && <input type="hidden" name="sort" value={params.sort} />}
              {!category && (
                <div>
                  <p className="mb-2 font-semibold text-navy">Categories</p>
                  <ul className="space-y-1">
                    {tree.map((c) => (
                      <li key={c.id}>
                        <Link href={`/category/${c.slug}`} className="hover:text-brand">
                          {c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <p className="mb-2 font-semibold text-navy">Price (Rs.)</p>
                <div className="flex items-center gap-2">
                  <input name="min" type="number" min={0} defaultValue={params.minPrice} placeholder="Min" className="h-9 w-full rounded-lg border px-2" />
                  <span>–</span>
                  <input name="max" type="number" min={0} defaultValue={params.maxPrice} placeholder="Max" className="h-9 w-full rounded-lg border px-2" />
                </div>
              </div>
              {!fixedBrand && res.facets.brands.length > 0 && (
                <div>
                  <p className="mb-2 font-semibold text-navy">Brands</p>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                    {res.facets.brands.map((b) => (
                      <label key={b.slug} className="flex items-center gap-2">
                        <input type="checkbox" name="brand" value={b.slug} defaultChecked={params.brands?.includes(b.slug)} className="size-4 accent-[var(--color-brand)]" />
                        {b.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <p className="mb-2 font-semibold text-navy">Customer rating</p>
                <select name="rating" defaultValue={params.rating ?? ""} className="h-9 w-full rounded-lg border px-2">
                  <option value="">Any</option>
                  <option value="4">4★ & above</option>
                  <option value="3">3★ & above</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="stock" value="1" defaultChecked={params.inStock} className="size-4 accent-[var(--color-brand)]" /> In stock only
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="onSale" value="1" defaultChecked={params.onSale} className="size-4 accent-[var(--color-brand)]" /> On sale
                </label>
              </div>
              <div className="flex gap-2">
                <button className="h-9 flex-1 rounded-lg bg-navy font-medium text-white hover:bg-brand">Apply</button>
                <Link href={params.q ? `${basePath}?q=${encodeURIComponent(params.q)}` : basePath} className="grid h-9 place-items-center rounded-lg px-3 ring-1 ring-navy/15">
                  Reset
                </Link>
              </div>
            </form>
          </details>
        </aside>
        <div>
          {res.items.length ? (
            <ProductGrid products={res.items} className="lg:grid-cols-3 xl:grid-cols-4" />
          ) : (
            <EmptyState
              icon={SearchX}
              title="No products found"
              description={params.q ? "Try a different spelling, fewer words, or browse a category." : "Try removing some filters."}
              action={<Link href="/products" className="rounded-full bg-navy px-5 py-2 text-sm text-white">Browse all products</Link>}
            />
          )}
          <Pagination page={res.page} pages={res.pages} makeHref={(p) => qs({ page: p > 1 ? String(p) : undefined })} />
        </div>
      </div>
    </div>
  );
}

function findWithChildren(tree: Awaited<ReturnType<typeof getCategoryTree>>, slug: string): (typeof tree)[number] | null {
  for (const n of tree) {
    if (n.slug === slug) return n;
    const f = findWithChildren(n.children, slug);
    if (f) return f;
  }
  return null;
}
