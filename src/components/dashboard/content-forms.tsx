"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton, TextField, TextAreaField, CheckboxField, Field, inputCls, SelectField } from "@/components/shared/form";
import { MultiSelect } from "@/components/shared/multi-select";
import { ImageField } from "@/components/shared/image-upload";
import { Button } from "@/components/ui/button";
import { SOCIAL_PLATFORMS } from "@/lib/contact";
import { HERO_INTERVAL, HERO_MODES, HERO_MODE_LABELS } from "@/lib/hero";
import { saveHomepageSectionsAction, saveCmsPageAction, saveZoneAction, saveProviderAction, saveLocationAction, saveSettingsAction } from "@/actions/admin/content";

type Section = { key: string; title: string; enabled: boolean; order: number; limit: number };

export function HomepageSectionsEditor({ initial }: { initial: Section[] }) {
  const [rows, setRows] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const n = [...r];
      const j = i + d;
      if (j < 0 || j >= n.length) return r;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  return (
    <div className="space-y-3">
      <div className="divide-y rounded-xl border bg-white">
        {rows.map((s, i) => (
          <div key={s.key} className="flex flex-wrap items-center gap-3 p-3">
            <div className="flex flex-col">
              <button type="button" onClick={() => move(i, -1)} className="text-muted-foreground hover:text-navy" aria-label="Move up"><ArrowUp className="size-4" /></button>
              <button type="button" onClick={() => move(i, 1)} className="text-muted-foreground hover:text-navy" aria-label="Move down"><ArrowDown className="size-4" /></button>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={s.enabled} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} className="size-4 accent-[var(--color-brand)]" />
              <span className="w-32 font-mono text-xs text-muted-foreground">{s.key}</span>
            </label>
            <input value={s.title} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} className={inputCls + " max-w-xs flex-1"} aria-label="Section title" />
            {!["hero", "newsletter"].includes(s.key) && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Items
                <input type="number" min={1} max={24} value={s.limit} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, limit: Number(e.target.value) } : x)))} className={inputCls + " w-20"} />
              </label>
            )}
          </div>
        ))}
      </div>
      <Button
        disabled={pending}
        className="bg-brand text-white hover:bg-brand-600"
        onClick={() =>
          start(async () => {
            const res = await saveHomepageSectionsAction(rows.map((r, i) => ({ ...r, order: i })));
            if (res.ok) toast.success(res.message);
            else toast.error(res.message);
            router.refresh();
          })
        }
      >
        {pending && <Loader2 className="size-4 animate-spin" />} Save homepage layout
      </Button>
    </div>
  );
}

export function CmsPageForm({ initial }: { initial?: { id: string; title: string; slug: string; body: string; faqs: { question: string; answer: string }[]; isPublished: boolean; seoTitle: string; seoDescription: string } }) {
  const [faqs, setFaqs] = useState(initial?.faqs ?? []);
  return (
    <ActionForm action={saveCmsPageAction} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <TextField label="Title" name="title" defaultValue={initial?.title} required />
        <TextField label="Slug (URL: /pages/…)" name="slug" defaultValue={initial?.slug} />
      </div>
      <TextAreaField label="Content" name="body" defaultValue={initial?.body} rows={14} hint="Plain text. Start a line with “## ” for a heading and “- ” for bullet points. Leave a blank line between paragraphs." />
      <div className="space-y-2">
        <p className="text-sm font-medium">FAQ items (optional)</p>
        {faqs.map((f, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
            <input name="faqQ[]" defaultValue={f.question} placeholder="Question" className={inputCls} />
            <input name="faqA[]" defaultValue={f.answer} placeholder="Answer" className={inputCls} />
            <button type="button" onClick={() => setFaqs((x) => x.filter((_, j) => j !== i))} className="grid size-9 place-items-center text-muted-foreground hover:text-rose-600" aria-label="Remove">
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setFaqs((x) => [...x, { question: "", answer: "" }])}>
          <Plus className="size-4" /> Add FAQ
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <TextField label="SEO title" name="seoTitle" defaultValue={initial?.seoTitle} />
        <TextField label="SEO description" name="seoDescription" defaultValue={initial?.seoDescription} />
      </div>
      <CheckboxField name="isPublished" label="Published" defaultChecked={initial?.isPublished ?? true} />
      <SubmitButton className="bg-brand text-white hover:bg-brand-600">Save page</SubmitButton>
    </ActionForm>
  );
}

export function ZoneForm({ initial, provinces, districts }: { initial?: { id: string; name: string; provinces: string[]; districts: string[]; fee: number; freeAbove?: number | null; estimatedDays?: string; priority: number; isActive: boolean }; provinces: string[]; districts: string[] }) {
  return (
    <ActionForm action={saveZoneAction} className="grid gap-4 md:grid-cols-3" key={initial?.id ?? "new"}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Zone name" name="name" defaultValue={initial?.name} required placeholder="Kathmandu Valley" />
      <TextField label="Delivery fee (Rs.)" name="fee" type="number" min={0} defaultValue={initial?.fee ?? 100} required />
      <TextField label="Free delivery above (Rs.)" name="freeAbove" type="number" min={0} defaultValue={initial?.freeAbove ?? ""} />
      <Field label="Provinces (empty = all)" name="provinces" className="md:col-span-3">
        <MultiSelect name="provinces" options={provinces.map((p) => ({ value: p, label: p }))} defaultValue={initial?.provinces} />
      </Field>
      <Field label="Districts (empty = whole province)" name="districts" className="md:col-span-3">
        <MultiSelect name="districts" options={districts.map((p) => ({ value: p, label: p }))} defaultValue={initial?.districts} />
      </Field>
      <TextField label="Estimated delivery" name="estimatedDays" defaultValue={initial?.estimatedDays} placeholder="1-2 days" />
      <TextField label="Priority" name="priority" type="number" defaultValue={initial?.priority ?? 0} hint="Higher zones are matched first" />
      <div className="pt-6"><CheckboxField name="isActive" label="Active" defaultChecked={initial?.isActive ?? true} /></div>
      <div className="md:col-span-3"><SubmitButton className="bg-brand text-white hover:bg-brand-600">Save zone</SubmitButton></div>
    </ActionForm>
  );
}

export function ProviderForm({ initial }: { initial?: { id: string; name: string; phone?: string; trackingUrlTemplate?: string; isActive: boolean } }) {
  return (
    <ActionForm action={saveProviderAction} className="grid gap-4 md:grid-cols-4" key={initial?.id ?? "new"}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField label="Courier name" name="name" defaultValue={initial?.name} required />
      <TextField label="Phone" name="phone" defaultValue={initial?.phone} />
      <TextField label="Tracking URL" name="trackingUrlTemplate" defaultValue={initial?.trackingUrlTemplate} placeholder="https://courier.com/track/{tracking}" />
      <div className="flex items-end gap-3 pb-1">
        <CheckboxField name="isActive" label="Active" defaultChecked={initial?.isActive ?? true} />
        <SubmitButton size="sm">Save</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function LocationForm({ provinces, districts }: { provinces: { id: string; name: string }[]; districts: { id: string; name: string }[] }) {
  const [type, setType] = useState("municipality");
  const parents = type === "district" ? provinces : type === "municipality" ? districts : [];
  return (
    <ActionForm action={saveLocationAction} className="grid gap-3 md:grid-cols-5" resetOnSuccess>
      <Field label="Type" name="type">
        <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
          <option value="province">Province</option>
          <option value="district">District</option>
          <option value="municipality">Municipality</option>
        </select>
      </Field>
      {parents.length > 0 ? <SelectField label="Parent" name="parent" options={parents.map((p) => ({ value: p.id, label: p.name }))} placeholder="Select" required /> : <div />}
      <TextField label="Name" name="name" required />
      {type === "municipality" ? <TextField label="Wards" name="wards" type="number" min={1} max={40} /> : <div />}
      <div className="flex items-end"><SubmitButton size="sm">Add</SubmitButton></div>
    </ActionForm>
  );
}

/* --------------------------------- Settings -------------------------------- */

type S = Record<string, unknown>;
const g = (s: S, path: string) => path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as S)[k] : undefined), s);
const str = (s: S, p: string) => (g(s, p) == null ? "" : String(g(s, p)));

function SettingsSection({ id, title, children, description, sections }: { id: string; title: string; description?: string; children: React.ReactNode; sections: string[] }) {
  if (!sections.includes(id)) return null;
  return (
    <section id={id} className="scroll-mt-20 rounded-xl border bg-white p-5">
      <h2 className="font-semibold text-navy">{title}</h2>
      {description && <p className="mb-4 text-xs text-muted-foreground">{description}</p>}
      <ActionForm action={saveSettingsAction} className="mt-4 grid gap-4 md:grid-cols-2">
        <input type="hidden" name="section" value={id} />
        {children}
        <div className="md:col-span-2"><SubmitButton className="bg-navy">Save {title.toLowerCase()}</SubmitButton></div>
      </ActionForm>
    </section>
  );
}

export function SettingsForms({ s, sections, gateways = {} }: { s: S; sections: string[]; gateways?: Record<string, boolean> }) {
  return (
    <div className="space-y-6">
      <SettingsSection sections={sections} id="general" title="Store details" description="Shown in the header, footer, contact page and SEO tags.">
        <TextField label="Store name" name="storeName" defaultValue={str(s, "storeName")} required />
        <TextField label="Tagline" name="tagline" defaultValue={str(s, "tagline")} />
        <ImageField name="logo" label="Logo (optional)" defaultValue={str(s, "logo")} folder="general" />
        <div />
        <div className="md:col-span-2"><CheckboxField name="announcement.enabled" label="Show announcement bar" defaultChecked={!!g(s, "announcement.enabled")} hint="Live promotions flagged for the announcement bar take precedence." /></div>
        <TextField label="Announcement text" name="announcement.text" defaultValue={str(s, "announcement.text")} />
        <TextField label="Announcement link" name="announcement.link" defaultValue={str(s, "announcement.link")} />
        <TextAreaField label="Footer — about" name="footer.about" defaultValue={str(s, "footer.about")} rows={2} />
        <TextField label="Footer — copyright" name="footer.copyright" defaultValue={str(s, "footer.copyright")} />
        <TextField label="Default SEO title" name="seo.title" defaultValue={str(s, "seo.title")} />
        <TextField label="Default SEO description" name="seo.description" defaultValue={str(s, "seo.description")} />
      </SettingsSection>

      <SettingsSection sections={sections} id="contact" title="Contact & social links" description="Shown in the header, footer and Contact Us page. Anything left blank is hidden from customers.">
        <TextField label="Customer support phone" name="contact.phone" type="tel" defaultValue={str(s, "contact.phone")} />
        <TextField label="Customer support email" name="contact.email" type="email" defaultValue={str(s, "contact.email")} />
        <TextField label="WhatsApp number" name="contact.whatsapp" type="tel" defaultValue={str(s, "contact.whatsapp")} hint="Nepali mobile numbers get +977 automatically." />
        <TextField label="Business address" name="contact.address" defaultValue={str(s, "contact.address")} />
        <TextAreaField label="Operating hours" name="contact.hours" defaultValue={str(s, "contact.hours")} rows={2} />
        <TextField label="Expected response time" name="contact.responseTime" defaultValue={str(s, "contact.responseTime")} placeholder="Within 1 business day" />
        <TextAreaField label="Customer support message" name="contact.supportNote" defaultValue={str(s, "contact.supportNote")} rows={2} className="md:col-span-2" hint="Shown in the Customer support box on the Contact Us page." />
        <TextAreaField label="Google Maps embed" name="contact.mapEmbed" defaultValue={str(s, "contact.mapEmbed")} rows={3} hint="Google Maps → Share → Embed a map → Copy HTML." />
        <TextField label="Google Maps link" name="contact.mapUrl" type="url" defaultValue={str(s, "contact.mapUrl")} hint="Google Maps → Share → Copy link. Adds a Visit us button." />
        {SOCIAL_PLATFORMS.map((p) => (
          <TextField key={p.key} label={`${p.label} URL`} name={`social.${p.key}`} type="url" defaultValue={str(s, `social.${p.key}`)} placeholder={`https://${p.hosts[0]}/…`} />
        ))}
      </SettingsSection>

      <SettingsSection sections={sections} id="hero" title="Hero slider" description="Controls the banner slider at the top of the homepage.">
        <SelectField label="What to show" name="hero.mode" defaultValue={str(s, "hero.mode") || "auto"} options={HERO_MODES.map((m) => ({ value: m, label: HERO_MODE_LABELS[m] }))} />
        <TextField label="Seconds per slide" name="hero.intervalSeconds" type="number" min={HERO_INTERVAL.min} max={HERO_INTERVAL.max} required defaultValue={str(s, "hero.intervalSeconds") || String(HERO_INTERVAL.default)} />
        <CheckboxField name="hero.autoplay" label="Scroll automatically" defaultChecked={g(s, "hero.autoplay") !== false} hint="Pauses while a customer points at the slider, and stays still for people who prefer reduced motion." />
      </SettingsSection>

      <SettingsSection sections={sections} id="company" title="Company & tax" description="Printed on invoices. Only charge VAT if your business is registered for VAT with the Inland Revenue Department.">
        <TextField label="Registered company name" name="company.name" defaultValue={str(s, "company.name")} required />
        <TextField label="PAN number (9 digits)" name="company.pan" defaultValue={str(s, "company.pan")} />
        <TextField label="Company address" name="company.address" defaultValue={str(s, "company.address")} />
        <TextField label="VAT registration number" name="company.vatNumber" defaultValue={str(s, "company.vatNumber")} />
        <TextField label="Invoice phone" name="company.phone" defaultValue={str(s, "company.phone")} />
        <TextField label="Invoice email" name="company.email" defaultValue={str(s, "company.email")} />
        <CheckboxField name="tax.vatRegistered" label="Business is VAT-registered" defaultChecked={!!g(s, "tax.vatRegistered")} />
        <CheckboxField name="tax.vatEnabled" label="Apply VAT to orders" defaultChecked={!!g(s, "tax.vatEnabled")} />
        <TextField label="VAT rate (%)" name="tax.vatRate" type="number" step="0.01" defaultValue={str(s, "tax.vatRate") || "13"} />
        <CheckboxField name="tax.pricesIncludeTax" label="Product prices already include VAT" defaultChecked={g(s, "tax.pricesIncludeTax") !== false} hint="If unchecked, VAT is added on top at checkout." />
      </SettingsSection>

      <SettingsSection sections={sections} id="payments" title="Payment methods" description="Online gateways are offered at checkout only when enabled here AND merchant credentials are set in the server environment.">
        <CheckboxField name="payments.cod.enabled" label="Cash on Delivery" defaultChecked={!!g(s, "payments.cod.enabled")} />
        <TextField label="COD maximum order (Rs., optional)" name="payments.cod.maxOrderAmount" type="number" defaultValue={str(s, "payments.cod.maxOrderAmount")} />
        <CheckboxField name="payments.esewa.enabled" label={`eSewa ${gateways.esewa ? "✓ credentials set" : "— set ESEWA_PRODUCT_CODE & ESEWA_SECRET_KEY"}`} defaultChecked={!!g(s, "payments.esewa.enabled")} />
        <CheckboxField name="payments.khalti.enabled" label={`Khalti ${gateways.khalti ? "✓ credentials set" : "— set KHALTI_SECRET_KEY"}`} defaultChecked={!!g(s, "payments.khalti.enabled")} />
        <CheckboxField name="payments.fonepay.enabled" label={`Fonepay ${gateways.fonepay ? "✓ credentials set" : "— set FONEPAY_MERCHANT_CODE & FONEPAY_SECRET_KEY"}`} defaultChecked={!!g(s, "payments.fonepay.enabled")} />
        <CheckboxField name="payments.bank_transfer.enabled" label="Bank transfer (manual verification)" defaultChecked={!!g(s, "payments.bank_transfer.enabled")} />
        <TextAreaField label="Bank transfer instructions" name="payments.bank_transfer.instructions" defaultValue={str(s, "payments.bank_transfer.instructions")} rows={3} className="md:col-span-2" hint="Bank name, account name/number, branch. Shown at checkout and on the confirmation page." />
      </SettingsSection>

      <SettingsSection sections={sections} id="promotions" title="Promotion policy" description="Only the Super Admin can change these.">
        <CheckboxField name="promotions.requireApproval" label="Promotions created by Admins require Super Admin approval" defaultChecked={g(s, "promotions.requireApproval") !== false} />
        <CheckboxField name="promotions.allowCouponWithPromotions" label="Allow coupons to combine with promotions (when both are marked combinable)" defaultChecked={!!g(s, "promotions.allowCouponWithPromotions")} />
      </SettingsSection>

      <SettingsSection sections={sections} id="shipping" title="Default delivery" description="Used when no delivery zone matches the customer's address.">
        <TextField label="Default delivery fee (Rs.)" name="shipping.defaultFee" type="number" defaultValue={str(s, "shipping.defaultFee") || "150"} />
        <TextField label="Free delivery above (Rs., 0 = off)" name="shipping.freeShippingAbove" type="number" defaultValue={str(s, "shipping.freeShippingAbove") || "0"} />
        <TextField label="Estimated delivery" name="shipping.estimatedDays" defaultValue={str(s, "shipping.estimatedDays")} />
      </SettingsSection>

      <SettingsSection sections={sections} id="notifications" title="Email notifications" description="In-dashboard notifications are always on; these control optional emails (requires SMTP).">
        <CheckboxField name="notifications.emailOnNewOrder" label="Email admins on every new order" defaultChecked={!!g(s, "notifications.emailOnNewOrder")} />
        <CheckboxField name="notifications.emailOnLowStock" label="Email admins on low stock" defaultChecked={!!g(s, "notifications.emailOnLowStock")} />
        <TextAreaField label="Admin notification emails" name="notifications.adminEmails" defaultValue={((g(s, "notifications.adminEmails") as string[]) ?? []).join(", ")} rows={2} className="md:col-span-2" />
      </SettingsSection>
    </div>
  );
}
