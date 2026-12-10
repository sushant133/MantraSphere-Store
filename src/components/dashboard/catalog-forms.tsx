"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton, TextField, TextAreaField, SelectField, CheckboxField, Field, inputCls } from "@/components/shared/form";
import { ImageField } from "@/components/shared/image-upload";
import { Button } from "@/components/ui/button";
import { saveCategoryAction, saveBrandAction, stockMovementAction, saveSupplierAction, recordPurchaseAction } from "@/actions/admin/catalog";
import { formatNPR } from "@/lib/format";

type Opt = { value: string; label: string };

export function CategoryForm({ initial, parents }: { initial?: { id: string; name: string; slug: string; parent: string; description: string; image: string; order: number; isPublished: boolean; isFeatured: boolean }; parents: Opt[] }) {
  return (
    <ActionForm action={saveCategoryAction} className="grid gap-4 md:grid-cols-2" key={initial?.id ?? "new"}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Name" name="name" defaultValue={initial?.name} required />
      <TextField label="Slug" name="slug" defaultValue={initial?.slug} placeholder="auto" />
      <SelectField label="Parent category" name="parent" defaultValue={initial?.parent ?? ""} placeholder="— None (top level) —" options={parents.filter((p) => p.value !== initial?.id)} />
      <TextField label="Display order" name="order" type="number" defaultValue={initial?.order ?? 0} />
      <TextAreaField label="Description" name="description" defaultValue={initial?.description} rows={2} className="md:col-span-2" />
      <ImageField name="image" label="Category image" defaultValue={initial?.image} folder="categories" />
      <div className="space-y-2">
        <CheckboxField name="isPublished" label="Published" defaultChecked={initial?.isPublished ?? true} />
        <CheckboxField name="isFeatured" label="Featured on homepage" defaultChecked={initial?.isFeatured} />
      </div>
      <div className="md:col-span-2">
        <SubmitButton className="bg-brand text-white hover:bg-brand-600">{initial ? "Save category" : "Create category"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function BrandForm({ initial }: { initial?: { id: string; name: string; slug: string; logo: string; description: string; isActive: boolean; isFeatured: boolean } }) {
  return (
    <ActionForm action={saveBrandAction} className="grid gap-4 md:grid-cols-2" key={initial?.id ?? "new"}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Brand name" name="name" defaultValue={initial?.name} required />
      <TextField label="Slug" name="slug" defaultValue={initial?.slug} placeholder="auto" />
      <TextAreaField label="Description" name="description" defaultValue={initial?.description} rows={2} />
      <ImageField name="logo" label="Logo" defaultValue={initial?.logo} folder="brands" />
      <div className="space-y-2">
        <CheckboxField name="isActive" label="Active" defaultChecked={initial?.isActive ?? true} />
        <CheckboxField name="isFeatured" label="Show in Popular Brands" defaultChecked={initial?.isFeatured} />
      </div>
      <div className="md:col-span-2">
        <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save brand</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function StockForm({ products, defaultProduct }: { products: (Opt & { variants: Opt[] })[]; defaultProduct?: string }) {
  const [pid, setPid] = useState(defaultProduct ?? "");
  const [type, setType] = useState("in");
  const variants = products.find((p) => p.value === pid)?.variants ?? [];
  return (
    <ActionForm action={stockMovementAction} className="grid gap-4 md:grid-cols-3" resetOnSuccess>
      <Field label="Product" name="productId" required className="md:col-span-2">
        <select name="productId" value={pid} onChange={(e) => setPid(e.target.value)} className={inputCls} required>
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </Field>
      {variants.length > 0 ? (
        <SelectField label="Variant" name="variantId" required options={variants} placeholder="Select variant" />
      ) : (
        <div />
      )}
      <Field label="Movement" name="type" required>
        <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
          <option value="in">Stock in (+)</option>
          <option value="out">Stock out (−)</option>
          <option value="adjustment">Adjustment (set counted qty)</option>
        </select>
      </Field>
      <TextField label={type === "adjustment" ? "Counted quantity" : "Quantity"} name="quantity" type="number" min={0} required />
      <TextField label="Reference" name="reference" placeholder="Invoice / challan no." />
      <TextField label="Reason" name="reason" required className="md:col-span-3" placeholder="e.g. Damaged in warehouse, stock count, supplier delivery" />
      <div className="md:col-span-3">
        <SubmitButton className="bg-navy">Record movement</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function SupplierForm({ initial }: { initial?: Record<string, string> }) {
  return (
    <ActionForm action={saveSupplierAction} className="grid gap-4 md:grid-cols-3" key={initial?.id ?? "new"}>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Supplier name" name="name" defaultValue={initial?.name} required />
      <TextField label="Contact person" name="contactPerson" defaultValue={initial?.contactPerson} />
      <TextField label="Phone" name="phone" defaultValue={initial?.phone} />
      <TextField label="Email" name="email" type="email" defaultValue={initial?.email} />
      <TextField label="PAN / VAT no." name="panNumber" defaultValue={initial?.panNumber} />
      <TextField label="Address" name="address" defaultValue={initial?.address} />
      <TextAreaField label="Notes" name="notes" defaultValue={initial?.notes} rows={2} className="md:col-span-3" />
      <div className="md:col-span-3">
        <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save supplier</SubmitButton>
      </div>
    </ActionForm>
  );
}

type Line = { product: string; variantId: string; quantity: number; unitCost: number };
export function PurchaseForm({ suppliers, products }: { suppliers: Opt[]; products: (Opt & { variants: Opt[] })[] }) {
  const [supplier, setSupplier] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState<Line[]>([{ product: "", variantId: "", quantity: 1, unitCost: 0 }]);
  const [pending, start] = useTransition();
  const router = useRouter();
  const total = lines.reduce((s, l) => s + l.quantity * l.unitCost, 0);
  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await recordPurchaseAction({ supplier, reference, items: lines.map((l) => ({ ...l, variantId: l.variantId || null })) });
          if (res.ok) {
            toast.success(res.message);
            setLines([{ product: "", variantId: "", quantity: 1, unitCost: 0 }]);
            setReference("");
            router.refresh();
          } else toast.error(res.message);
        });
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className={inputCls} required aria-label="Supplier">
          <option value="">Select supplier</option>
          {suppliers.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Supplier bill / reference no." className={inputCls} />
      </div>
      {lines.map((l, i) => {
        const variants = products.find((p) => p.value === l.product)?.variants ?? [];
        return (
          <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[2fr_1fr_0.7fr_0.9fr_auto]">
            <select value={l.product} onChange={(e) => set(i, { product: e.target.value, variantId: "" })} className={inputCls} required aria-label="Product">
              <option value="">Product</option>
              {products.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <select value={l.variantId} onChange={(e) => set(i, { variantId: e.target.value })} className={inputCls} disabled={!variants.length} required={variants.length > 0} aria-label="Variant">
              <option value="">{variants.length ? "Variant" : "—"}</option>
              {variants.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
            <input type="number" min={1} value={l.quantity} onChange={(e) => set(i, { quantity: Number(e.target.value) })} className={inputCls} aria-label="Quantity" />
            <input type="number" min={0} step="0.01" value={l.unitCost} onChange={(e) => set(i, { unitCost: Number(e.target.value) })} className={inputCls} aria-label="Unit cost" />
            <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:text-rose-600" aria-label="Remove line">
              <Trash2 className="size-4" />
            </button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { product: "", variantId: "", quantity: 1, unitCost: 0 }])}>
          <Plus className="size-4" /> Add line
        </Button>
        <span className="text-sm">Total: <b>{formatNPR(total)}</b></span>
      </div>
      <Button type="submit" disabled={pending} className="bg-navy">
        {pending && <Loader2 className="size-4 animate-spin" />} Record purchase & receive stock
      </Button>
    </form>
  );
}
