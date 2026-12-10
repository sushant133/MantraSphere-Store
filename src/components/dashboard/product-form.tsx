"use client";

import { useState, useTransition } from "react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { productSchema, type ProductInput } from "@/lib/validations";
import { saveProductAction } from "@/actions/admin/catalog";
import { GalleryEditor } from "@/components/shared/image-upload";
import { inputCls } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Opt = { value: string; label: string };

export function ProductForm({
  id,
  initial,
  categories,
  brands,
  base,
  canPublish,
}: {
  id?: string;
  initial?: Partial<ProductInput>;
  categories: Opt[];
  brands: Opt[];
  base: string;
  canPublish: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tagText, setTagText] = useState((initial?.tags ?? []).join(", "));
  const form = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      sku: "",
      category: "",
      regularPrice: 0,
      sellingPrice: 0,
      stock: 0,
      lowStockThreshold: 5,
      images: [],
      specifications: [],
      hasVariants: false,
      variants: [],
      tags: [],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      isTrending: false,
      isActive: true,
      status: "draft",
      ...initial,
    },
  });
  const { register, control, handleSubmit, watch, formState } = form;
  const specs = useFieldArray({ control, name: "specifications" });
  const variants = useFieldArray({ control, name: "variants" });
  const hasVariants = watch("hasVariants");
  const e = formState.errors as Record<string, { message?: string } | undefined>;
  const Err = ({ k }: { k: string }) => (e[k]?.message ? <p className="mt-1 text-xs text-destructive">{e[k]?.message}</p> : null);

  const onSubmit = handleSubmit((values) => {
    values.tags = tagText.split(",").map((t) => t.trim()).filter(Boolean);
    start(async () => {
      const res = await saveProductAction(id ?? null, values);
      if (!res.ok) {
        toast.error(res.message);
        if (res.fieldErrors) for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as keyof ProductInput, { message: v[0] });
        return;
      }
      toast.success(res.message ?? "Saved");
      if (!id && res.data) router.push(`${base}/products/${res.data.id}`);
      else router.refresh();
    });
  }, () => toast.error("Please fix the highlighted fields."));

  const L = ({ children }: { children: React.ReactNode }) => <label className="text-sm font-medium">{children}</label>;

  return (
    <form onSubmit={onSubmit} className="grid gap-6 xl:grid-cols-[1fr_340px]" noValidate>
      <div className="space-y-6">
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Basic information</h2>
          <div>
            <L>Product name *</L>
            <input {...register("name")} className={inputCls} />
            <Err k="name" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <L>SKU *</L>
              <input {...register("sku")} className={cn(inputCls, "uppercase")} />
              <Err k="sku" />
            </div>
            <div>
              <L>URL slug</L>
              <input {...register("slug")} className={inputCls} placeholder="auto-generated from name" />
            </div>
          </div>
          <div>
            <L>Short description</L>
            <textarea {...register("shortDescription")} rows={2} className={cn(inputCls, "h-auto py-2")} />
          </div>
          <div>
            <L>Full description</L>
            <textarea {...register("description")} rows={8} className={cn(inputCls, "h-auto py-2")} />
          </div>
        </section>

        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Images</h2>
          <Controller control={control} name="images" render={({ field }) => <GalleryEditor value={(field.value ?? []) as { url: string; alt?: string }[]} onChange={field.onChange} />} />
          <Err k="images" />
        </section>

        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Pricing (NPR)</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <L>Regular price (MRP) *</L>
              <input type="number" step="0.01" {...register("regularPrice", { valueAsNumber: true })} className={inputCls} />
              <Err k="regularPrice" />
            </div>
            <div>
              <L>Selling price *</L>
              <input type="number" step="0.01" {...register("sellingPrice", { valueAsNumber: true })} className={inputCls} />
              <Err k="sellingPrice" />
            </div>
            <div>
              <L>Discount price</L>
              <input type="number" step="0.01" {...register("discountPrice", { setValueAs: (v) => (v === "" || v == null ? undefined : Number(v)) })} className={inputCls} />
              <Err k="discountPrice" />
            </div>
            <div>
              <L>Cost price</L>
              <input type="number" step="0.01" {...register("costPrice", { setValueAs: (v) => (v === "" || v == null ? undefined : Number(v)) })} className={inputCls} />
              <p className="mt-1 text-[11px] text-muted-foreground">Private. Used for profit reports.</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Festival offers, flash sales and coupons are applied automatically on top of the selling/discount price according to priority rules.</p>
        </section>

        <section className="space-y-4 rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">Inventory & variants</h2>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register("hasVariants")} className="size-4 accent-[var(--color-brand)]" /> This product has colour/size options
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {!hasVariants && (
              <div>
                <L>Stock quantity *</L>
                <input type="number" {...register("stock", { valueAsNumber: true })} className={inputCls} />
                <p className="mt-1 text-[11px] text-muted-foreground">Changes are recorded in inventory history.</p>
              </div>
            )}
            <div>
              <L>Low-stock alert at</L>
              <input type="number" {...register("lowStockThreshold", { valueAsNumber: true })} className={inputCls} />
            </div>
          </div>
          {hasVariants && (
            <div className="space-y-2">
              <div className="hidden grid-cols-[1.2fr_1fr_1fr_1fr_0.8fr_auto] gap-2 text-xs font-medium text-muted-foreground sm:grid">
                <span>Variant SKU</span><span>Colour</span><span>Size / capacity</span><span>Price (optional)</span><span>Stock</span><span />
              </div>
              {variants.fields.map((f, i) => (
                <div key={f.id} className="grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_1fr_1fr_1fr_0.8fr_auto]">
                  <input {...register(`variants.${i}.sku`)} placeholder="SKU" className={inputCls} />
                  <input {...register(`variants.${i}.color`)} placeholder="Black" className={inputCls} />
                  <input {...register(`variants.${i}.size`)} placeholder="1.5L" className={inputCls} />
                  <input type="number" step="0.01" {...register(`variants.${i}.price`, { setValueAs: (v) => (v === "" || v == null ? null : Number(v)) })} placeholder="Same" className={inputCls} />
                  <input type="number" {...register(`variants.${i}.stock`, { valueAsNumber: true })} className={inputCls} />
                  <button type="button" onClick={() => variants.remove(i)} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-rose-50 hover:text-rose-600" aria-label="Remove variant">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => variants.append({ sku: "", color: "", size: "", price: null, stock: 0, isActive: true })}>
                <Plus className="size-4" /> Add variant
              </Button>
              <Err k="variants" />
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Specifications</h2>
          {specs.fields.map((f, i) => (
            <div key={f.id} className="flex gap-2">
              <input {...register(`specifications.${i}.key`)} placeholder="e.g. Power" className={inputCls} />
              <input {...register(`specifications.${i}.value`)} placeholder="e.g. 1200 W" className={inputCls} />
              <button type="button" onClick={() => specs.remove(i)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-rose-50 hover:text-rose-600" aria-label="Remove">
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => specs.append({ key: "", value: "" })}>
            <Plus className="size-4" /> Add specification
          </Button>
        </section>

        <section className="grid gap-4 rounded-xl border bg-white p-5 sm:grid-cols-2">
          <h2 className="font-semibold text-navy sm:col-span-2">SEO</h2>
          <div>
            <L>SEO title</L>
            <input {...register("seoTitle")} className={inputCls} maxLength={160} />
          </div>
          <div>
            <L>SEO description</L>
            <input {...register("seoDescription")} className={inputCls} maxLength={320} />
          </div>
        </section>
      </div>

      <aside className="space-y-6">
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Publishing</h2>
          <div>
            <L>Status</L>
            <select {...register("status")} className={inputCls}>
              <option value="draft">Draft (hidden)</option>
              <option value="published" disabled={!canPublish && initial?.status !== "published"}>
                Published {canPublish ? "" : "(no permission)"}
              </option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register("isActive")} className="size-4 accent-[var(--color-brand)]" /> Active (sellable)
          </label>
          <Button type="submit" className="w-full bg-brand text-white hover:bg-brand-600" disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />} {id ? "Save product" : "Create product"}
          </Button>
        </section>
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Organisation</h2>
          <div>
            <L>Category *</L>
            <select {...register("category")} className={inputCls}>
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <Err k="category" />
          </div>
          <div>
            <L>Brand</L>
            <select {...register("brand")} className={inputCls}>
              <option value="">No brand</option>
              {brands.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <L>Tags</L>
            <input value={tagText} onChange={(ev) => setTagText(ev.target.value)} className={inputCls} placeholder="led, smart tv, 4k" />
          </div>
          <div>
            <L>Warranty</L>
            <input {...register("warranty")} className={inputCls} placeholder="1 year brand warranty" />
          </div>
          <div>
            <L>Delivery info</L>
            <input {...register("deliveryInfo")} className={inputCls} placeholder="Ships within 24 hours" />
          </div>
        </section>
        <section className="space-y-2.5 rounded-xl border bg-white p-5 text-sm">
          <h2 className="mb-1 font-semibold text-navy">Merchandising</h2>
          {(["isFeatured", "isNewArrival", "isBestSeller", "isTrending"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" {...register(k)} className="size-4 accent-[var(--color-brand)]" />
              {{ isFeatured: "Featured", isNewArrival: "New arrival", isBestSeller: "Best seller", isTrending: "Trending" }[k]}
            </label>
          ))}
        </section>
      </aside>
    </form>
  );
}
