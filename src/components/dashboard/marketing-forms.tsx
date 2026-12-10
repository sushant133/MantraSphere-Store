"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton, TextField, TextAreaField, SelectField, CheckboxField, Field, inputCls } from "@/components/shared/form";
import { ImageField } from "@/components/shared/image-upload";
import { MultiSelect } from "@/components/shared/multi-select";
import { Button } from "@/components/ui/button";
import type { PromotionKind } from "@/lib/permissions";
import { savePromotionAction, saveFlashSaleAction, saveCouponAction, saveBannerAction } from "@/actions/admin/marketing";

const KIND_OPTIONS: Record<PromotionKind, string> = { festival: "Festival offer", special: "Special sale", discount_campaign: "Discount campaign" };

type Opt = { value: string; label: string };

export type PromotionInit = {
  id?: string;
  kind?: PromotionKind;
  name?: string;
  slug?: string;
  festivalName?: string;
  description?: string;
  bannerImage?: string;
  desktopBanner?: string;
  mobileBanner?: string;
  startsAt?: string;
  endsAt?: string;
  discountType?: string;
  discountValue?: number;
  valueType?: string;
  scope?: string;
  products?: string[];
  categories?: string[];
  brands?: string[];
  bundleProducts?: string[];
  minOrderAmount?: number;
  maxDiscount?: number;
  couponCode?: string;
  priority?: number;
  showOnHomepage?: boolean;
  showOnProductPages?: boolean;
  showInAnnouncementBar?: boolean;
  combinableWithCoupons?: boolean;
};

const FESTIVALS = ["Dashain", "Tihar", "Teej", "Holi", "Chhath", "Nepali New Year", "Christmas", "New Year", "Lhosar", "Shivaratri", "Independence / National Day", "Black Friday", "Clearance"];

export function PromotionForm({
  initial,
  products,
  categories,
  brands,
  kinds,
  publishable,
  canEditBanners,
  approvalRequired,
  isSuper,
}: {
  initial?: PromotionInit;
  products: Opt[];
  categories: Opt[];
  brands: Opt[];
  /** Campaign types this person may save, and those they may publish. */
  kinds: PromotionKind[];
  publishable: PromotionKind[];
  canEditBanners: boolean;
  approvalRequired: boolean;
  isSuper: boolean;
}) {
  const [type, setType] = useState(initial?.discountType ?? "percentage");
  const [scope, setScope] = useState(initial?.scope ?? "all");
  const [kind, setKind] = useState<PromotionKind>(initial?.kind ?? kinds[0]);
  const needsValue = !["bogo", "free_delivery"].includes(type);
  const hasValueType = ["cart", "bundle"].includes(type);
  return (
    <ActionForm action={savePromotionAction} className="grid gap-6 xl:grid-cols-[1fr_340px]">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="space-y-6">
        <section className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-2">
          <h2 className="font-semibold text-navy md:col-span-2">Campaign</h2>
          <Field label="Campaign type" name="kind" required>
            <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as PromotionKind)} className={inputCls}>
              {kinds.map((k) => <option key={k} value={k}>{KIND_OPTIONS[k]}</option>)}
            </select>
          </Field>
          {kind === "festival" ? (
            <Field label="Festival" name="festivalName">
              <input name="festivalName" list="festivals" defaultValue={initial?.festivalName} className={inputCls} placeholder="Dashain" />
              <datalist id="festivals">{FESTIVALS.map((f) => <option key={f} value={f} />)}</datalist>
            </Field>
          ) : (
            <div />
          )}
          <TextField label="Campaign name" name="name" defaultValue={initial?.name} required placeholder="Dashain Maha Offer 2083" />
          <TextField label="Slug" name="slug" defaultValue={initial?.slug} placeholder="auto" />
          <TextAreaField label="Description" name="description" defaultValue={initial?.description} rows={3} className="md:col-span-2" />
          <TextField label="Starts (Nepal time)" name="startsAt" type="datetime-local" defaultValue={initial?.startsAt} required />
          <TextField label="Ends (Nepal time)" name="endsAt" type="datetime-local" defaultValue={initial?.endsAt} required />
        </section>

        <section className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-3">
          <h2 className="font-semibold text-navy md:col-span-3">Discount</h2>
          <Field label="Discount type" name="discountType" required>
            <select name="discountType" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
              <option value="percentage">Percentage off products</option>
              <option value="fixed">Fixed amount off products</option>
              <option value="cart">Cart-based discount</option>
              <option value="bogo">Buy one get one</option>
              <option value="bundle">Bundle offer</option>
              <option value="free_delivery">Free delivery</option>
            </select>
          </Field>
          {needsValue && <TextField label={type === "percentage" ? "Discount (%)" : hasValueType ? "Discount value" : "Discount (Rs.)"} name="discountValue" type="number" step="0.01" min={0} defaultValue={initial?.discountValue ?? ""} required />}
          {!needsValue && <input type="hidden" name="discountValue" value="0" />}
          {hasValueType ? (
            <SelectField label="Value is" name="valueType" defaultValue={initial?.valueType ?? "percentage"} options={[{ value: "percentage", label: "Percentage %" }, { value: "fixed", label: "Fixed Rs." }]} />
          ) : (
            <input type="hidden" name="valueType" value="percentage" />
          )}
          <TextField label="Minimum order (Rs.)" name="minOrderAmount" type="number" min={0} defaultValue={initial?.minOrderAmount ?? ""} hint={["percentage", "fixed"].includes(type) ? "Leave 0 for product discounts shown on listing prices." : undefined} />
          <TextField label="Maximum discount (Rs.)" name="maxDiscount" type="number" min={0} defaultValue={initial?.maxDiscount ?? ""} />
          <TextField label="Unlock code (optional)" name="couponCode" defaultValue={initial?.couponCode} hint="If set, the offer applies only when this code is entered." />
          {type === "bundle" ? (
            <div className="md:col-span-3">
              <Field label="Bundle products (all must be in cart)" name="bundleProducts">
                <MultiSelect name="bundleProducts" options={products} defaultValue={initial?.bundleProducts} placeholder="Search products…" />
              </Field>
              <input type="hidden" name="scope" value="all" />
            </div>
          ) : (
            <>
              <Field label="Applies to" name="scope">
                <select name="scope" value={scope} onChange={(e) => setScope(e.target.value)} className={inputCls}>
                  <option value="all">All products</option>
                  <option value="categories">Specific categories</option>
                  <option value="brands">Specific brands</option>
                  <option value="products">Specific products</option>
                </select>
              </Field>
              <div className="md:col-span-2">
                {scope === "products" && <Field label="Products" name="products"><MultiSelect name="products" options={products} defaultValue={initial?.products} /></Field>}
                {scope === "categories" && <Field label="Categories (includes subcategories)" name="categories"><MultiSelect name="categories" options={categories} defaultValue={initial?.categories} /></Field>}
                {scope === "brands" && <Field label="Brands" name="brands"><MultiSelect name="brands" options={brands} defaultValue={initial?.brands} /></Field>}
              </div>
            </>
          )}
        </section>

        <section className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-3">
          <h2 className="font-semibold text-navy md:col-span-3">Banners</h2>
          {canEditBanners ? (
            <>
              <ImageField name="bannerImage" label="Card banner" defaultValue={initial?.bannerImage} folder="promotions" />
              <ImageField name="desktopBanner" label="Desktop banner (1600×500)" defaultValue={initial?.desktopBanner} folder="promotions" />
              <ImageField name="mobileBanner" label="Mobile banner (800×800)" defaultValue={initial?.mobileBanner} folder="promotions" />
            </>
          ) : (
            <p className="text-sm text-muted-foreground md:col-span-3">Changing pictures needs the Banners edit permission. Ask the Super Admin to add them or switch it on.</p>
          )}
        </section>
      </div>

      <aside className="space-y-6">
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Priority & display</h2>
          <TextField label="Priority" name="priority" type="number" min={0} max={1000} defaultValue={initial?.priority ?? 10} hint="Higher wins when several offers match the same product. Offers never stack." />
          <CheckboxField name="showOnHomepage" label="Display on homepage" defaultChecked={initial?.showOnHomepage ?? true} />
          <CheckboxField name="showOnProductPages" label="Display on product pages" defaultChecked={initial?.showOnProductPages ?? true} />
          <CheckboxField name="showInAnnouncementBar" label="Show in announcement bar" defaultChecked={initial?.showInAnnouncementBar} />
          <CheckboxField name="combinableWithCoupons" label="Allow coupons on top" hint="Also requires the store-wide setting." defaultChecked={initial?.combinableWithCoupons} />
        </section>
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-navy">Save</h2>
          {approvalRequired && !isSuper && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">Approval is required: submitted campaigns stay hidden until the Super Admin approves them.</p>}
          <SubmitButton name="intent" value="draft" variant="outline" className="w-full">Save draft</SubmitButton>
          {isSuper || (!approvalRequired && publishable.includes(kind)) ? (
            <SubmitButton name="intent" value="publish" className="w-full bg-brand text-white hover:bg-brand-600">{isSuper ? "Approve & publish" : "Publish"}</SubmitButton>
          ) : (
            <SubmitButton name="intent" value="submit" className="w-full bg-navy">Submit for approval</SubmitButton>
          )}
        </section>
      </aside>
    </ActionForm>
  );
}

type FlashItem = { product: string; salePrice: number; quantityLimit: number; perCustomerLimit: number; sold?: number };

export function FlashSaleForm({
  id,
  initial,
  products,
  base,
  canPublish,
  approvalRequired,
  isSuper,
}: {
  id?: string;
  initial?: { name: string; slug: string; description: string; banner: string; startsAt: string; endsAt: string; items: FlashItem[] };
  products: (Opt & { price: number })[];
  base: string;
  canPublish: boolean;
  approvalRequired: boolean;
  isSuper: boolean;
}) {
  const [f, setF] = useState({ name: initial?.name ?? "", slug: initial?.slug ?? "", description: initial?.description ?? "", banner: initial?.banner ?? "", startsAt: initial?.startsAt ?? "", endsAt: initial?.endsAt ?? "" });
  const [items, setItems] = useState<FlashItem[]>(initial?.items ?? []);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = (i: number, p: Partial<FlashItem>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const save = (intent: "draft" | "submit" | "publish") =>
    start(async () => {
      const res = await saveFlashSaleAction(id ?? null, { ...f, items: items.map(({ sold, ...rest }) => (void sold, rest)), intent });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message ?? "Saved");
      if (!id && res.data) router.push(`${base}/flash-sales/${res.data.id}`);
      else router.refresh();
    });
  return (
    <div className="space-y-6">
      <section className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">Name *<input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="space-y-1.5 text-sm font-medium">Slug<input className={inputCls} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} placeholder="auto" /></label>
        <label className="space-y-1.5 text-sm font-medium">Starts (Nepal time) *<input type="datetime-local" className={inputCls} value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></label>
        <label className="space-y-1.5 text-sm font-medium">Ends (Nepal time) *<input type="datetime-local" className={inputCls} value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} /></label>
        <label className="space-y-1.5 text-sm font-medium md:col-span-2">Description<textarea className={inputCls + " h-auto py-2"} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className="space-y-1.5 text-sm font-medium md:col-span-2">Banner image URL<input className={inputCls} value={f.banner} onChange={(e) => setF({ ...f, banner: e.target.value })} placeholder="https://…" /></label>
      </section>
      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="font-semibold text-navy">Products & special prices</h2>
        <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 text-xs font-medium text-muted-foreground md:grid">
          <span>Product (current price)</span><span>Flash price (Rs.)</span><span>Limited quantity</span><span>Per-customer limit (0 = none)</span><span />
        </div>
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <select value={it.product} onChange={(e) => set(i, { product: e.target.value })} className={inputCls + " col-span-2 md:col-span-1"} aria-label="Product">
              <option value="">Select product</option>
              {products.map((p) => <option key={p.value} value={p.value}>{p.label} — Rs. {p.price}</option>)}
            </select>
            <input type="number" min={0} value={it.salePrice} onChange={(e) => set(i, { salePrice: Number(e.target.value) })} className={inputCls} aria-label="Flash price" />
            <input type="number" min={1} value={it.quantityLimit} onChange={(e) => set(i, { quantityLimit: Number(e.target.value) })} className={inputCls} aria-label="Quantity limit" />
            <input type="number" min={0} value={it.perCustomerLimit} onChange={(e) => set(i, { perCustomerLimit: Number(e.target.value) })} className={inputCls} aria-label="Per customer limit" />
            <button type="button" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:text-rose-600" aria-label="Remove">
              <Trash2 className="size-4" />
            </button>
            {it.sold ? <p className="col-span-full -mt-1 text-xs text-muted-foreground">{it.sold} already sold</p> : null}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setItems((xs) => [...xs, { product: "", salePrice: 0, quantityLimit: 10, perCustomerLimit: 2 }])}>
          <Plus className="size-4" /> Add product
        </Button>
      </section>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={pending} onClick={() => save("draft")}>{pending && <Loader2 className="size-4 animate-spin" />} Save draft</Button>
        {isSuper || (!approvalRequired && canPublish) ? (
          <Button className="bg-brand text-white hover:bg-brand-600" disabled={pending} onClick={() => save("publish")}>{isSuper ? "Approve & schedule" : "Publish"}</Button>
        ) : (
          <Button className="bg-navy" disabled={pending} onClick={() => save("submit")}>Submit for approval</Button>
        )}
        <span className="text-xs text-muted-foreground">Activates and ends automatically at the scheduled times.</span>
      </div>
    </div>
  );
}

export function CouponForm({ initial, products, categories, canActivate }: { initial?: Record<string, unknown> & { id?: string }; products: Opt[]; categories: Opt[]; canActivate: boolean }) {
  const [type, setType] = useState(String(initial?.type ?? "percentage"));
  const [cat, setCat] = useState(String(initial?.category ?? "general"));
  const s = (k: string) => (initial?.[k] == null ? undefined : String(initial[k]));
  return (
    <ActionForm action={saveCouponAction} className="grid gap-4 md:grid-cols-3" key={initial?.id ?? "new"}>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Coupon code" name="code" defaultValue={s("code")} required className="uppercase" />
      <Field label="Coupon kind" name="category">
        <select name="category" value={cat} onChange={(e) => setCat(e.target.value)} className={inputCls}>
          <option value="general">General</option>
          <option value="first_order">First order only</option>
          <option value="festival">Festival</option>
          <option value="customer_specific">Customer-specific</option>
        </select>
      </Field>
      <Field label="Discount type" name="type">
        <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
          <option value="percentage">Percentage</option>
          <option value="fixed">Fixed amount</option>
          <option value="free_shipping">Free shipping</option>
        </select>
      </Field>
      {type !== "free_shipping" ? <TextField label={type === "percentage" ? "Value (%)" : "Value (Rs.)"} name="value" type="number" min={0} defaultValue={s("value")} required /> : <div />}
      <TextField label="Minimum order value" name="minOrderValue" type="number" min={0} defaultValue={s("minOrderValue")} />
      <TextField label="Maximum discount" name="maxDiscount" type="number" min={0} defaultValue={s("maxDiscount")} />
      <TextField label="Total usage limit" name="usageLimit" type="number" min={1} defaultValue={s("usageLimit")} hint="Blank = unlimited" />
      <TextField label="Per-customer limit" name="perCustomerLimit" type="number" min={1} defaultValue={s("perCustomerLimit") ?? "1"} />
      <TextField label="Description" name="description" defaultValue={s("description")} />
      <TextField label="Starts" name="startsAt" type="datetime-local" defaultValue={s("startsAt")} />
      <TextField label="Expires" name="endsAt" type="datetime-local" defaultValue={s("endsAt")} />
      <div />
      <Field label="Only for products (optional)" name="products" className="md:col-span-3">
        <MultiSelect name="products" options={products} defaultValue={(initial?.products as string[]) ?? []} />
      </Field>
      <Field label="Only for categories (optional)" name="categories" className="md:col-span-3">
        <MultiSelect name="categories" options={categories} defaultValue={(initial?.categories as string[]) ?? []} />
      </Field>
      {cat === "customer_specific" && <TextAreaField label="Customer emails" name="customerEmails" defaultValue={s("customerEmails")} rows={2} className="md:col-span-3" hint="Comma or newline separated. Must be registered customers." />}
      <div className="space-y-2 md:col-span-3">
        <CheckboxField name="combinableWithPromotions" label="Can be combined with promotions" defaultChecked={!!initial?.combinableWithPromotions} />
        <CheckboxField name="isActive" label={canActivate ? "Active" : "Active (requires publish permission)"} defaultChecked={initial ? !!initial.isActive : canActivate} />
      </div>
      <div className="md:col-span-3">
        <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save coupon</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function BannerForm({ initial, position = "hero", destinations = [] }: { initial?: Record<string, unknown> & { id?: string }; position?: string; destinations?: Opt[] }) {
  const s = (k: string) => (initial?.[k] == null ? undefined : String(initial[k]));
  return (
    <ActionForm action={saveBannerAction} className="grid gap-4 md:grid-cols-3" key={initial?.id ?? "new"}>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Title" name="heading" defaultValue={s("heading")} required maxLength={140} className="md:col-span-2" />
      <SelectField
        label="Display position"
        name="position"
        defaultValue={s("position") ?? position}
        options={[
          { value: "hero", label: "Homepage hero: promotion" },
          { value: "hero_default", label: "Homepage hero: default banner" },
          { value: "top_promo", label: "Top promotional strip" },
          { value: "festival", label: "Festival section" },
          { value: "mid_page", label: "Homepage mid-page" },
          { value: "category", label: "Category pages" },
        ]}
      />
      <TextField label="Subtitle" name="subheading" defaultValue={s("subheading")} maxLength={300} className="md:col-span-2" />
      <SelectField label="Theme" name="theme" defaultValue={s("theme") ?? "navy"} options={[{ value: "navy", label: "Navy" }, { value: "orange", label: "Orange" }, { value: "light", label: "Light" }]} />
      <TextAreaField label="Description" name="description" defaultValue={s("description")} rows={2} maxLength={600} className="md:col-span-3" />
      <TextField label="Button text" name="buttonText" defaultValue={s("buttonText")} maxLength={40} placeholder="Shop the sale" />
      <TextField label="Destination" name="link" defaultValue={s("link")} placeholder="/offers/dashain" list="banner-destinations" autoComplete="off" hint="Type to find an offer, category, product or page, or paste an https:// link. The whole banner is clickable." />
      <datalist id="banner-destinations">
        {destinations.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
      </datalist>
      <TextField label="Order" name="order" type="number" defaultValue={s("order") ?? "0"} />
      <ImageField name="desktopImage" label="Desktop image (1600×520)" defaultValue={s("desktopImage")} folder="banners" />
      <ImageField name="mobileImage" label="Mobile image (800×800, optional)" defaultValue={s("mobileImage")} folder="banners" />
      <div className="space-y-3">
        <TextField label="Start date (Nepal time)" name="startsAt" type="datetime-local" defaultValue={s("startsAt")} hint="Blank = show immediately" />
        <TextField label="End date (Nepal time)" name="endsAt" type="datetime-local" defaultValue={s("endsAt")} hint="Blank = no end date" />
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3 md:col-span-3">
        <CheckboxField name="isPublished" label="Enabled" hint="Shown to customers between the start and end dates." defaultChecked={!!initial?.isPublished} />
        <CheckboxField name="showText" label="Show text over the image" hint="Turn off when the artwork already contains its own text." defaultChecked={initial?.showText !== false} />
      </div>
      <div className="md:col-span-3">
        <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save banner</SubmitButton>
      </div>
    </ActionForm>
  );
}
