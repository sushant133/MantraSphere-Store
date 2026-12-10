import Link from "next/link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { HERO_MODE_LABELS, SAMPLE_SLIDES } from "@/lib/hero";
import { Banner, BANNER_POSITIONS, BANNER_SORT, Promotion } from "@/models/marketing";
import { Category, Product } from "@/models/catalog";
import { CmsPage } from "@/models/system";
import { getSettings } from "@/services/settings";
import { formatDate, toLocalDateTimeInput } from "@/lib/format";
import { PageHeader, Card, DataTable, LinkButton, sp1 } from "@/components/dashboard/ui";
import { BannerForm } from "@/components/dashboard/marketing-forms";
import { SettingsForms } from "@/components/dashboard/content-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { createDefaultBannersAction, deleteBannerAction, moveBannerAction, toggleBannerAction } from "@/actions/admin/marketing";

export const metadata = { title: "Banners" };

/** Suggestions for the banner "Destination" field. */
async function destinations() {
  const [promos, cats, pages, products] = await Promise.all([
    Promotion.find().sort({ createdAt: -1 }).limit(50).select("name slug").lean(),
    Category.find({ isPublished: true }).sort({ name: 1 }).select("name slug").lean(),
    CmsPage.find({ isPublished: true }).select("title slug").lean(),
    Product.find({ status: "published", isActive: true }).sort({ createdAt: -1 }).limit(200).select("name slug").lean(),
  ]);
  return [
    { value: "/products", label: "All products" },
    { value: "/offers", label: "All offers" },
    { value: "/flash-sale", label: "Flash sale" },
    ...promos.map((p) => ({ value: `/offers/${p.slug}`, label: `Offer: ${p.name}` })),
    ...cats.map((c) => ({ value: `/category/${c.slug}`, label: `Category: ${c.name}` })),
    ...products.map((p) => ({ value: `/products/${p.slug}`, label: `Product: ${p.name}` })),
    ...pages.map((p) => ({ value: `/pages/${p.slug}`, label: `Page: ${p.title}` })),
  ];
}

export default async function BannersPage({ params, searchParams }: PageProps<"/[portal]/banners">) {
  const { base, staff } = await dashPage(params, "banners");
  const sp = await searchParams;
  const edit = sp1(sp, "edit");
  const position = BANNER_POSITIONS.find((p) => p === sp1(sp, "position")) ?? "hero";
  await connectDB();
  const [banners, settings] = await Promise.all([Banner.find().sort(BANNER_SORT).lean(), getSettings()]);
  const can = (a: "create" | "edit" | "delete" | "publish" | "unpublish" | "manage_settings") => hasPermission(staff, "banners", a);
  const editing = edit && mongoose.isValidObjectId(edit) ? banners.find((b) => String(b._id) === edit) : null;
  const showForm = (edit === "new" && can("create")) || (editing && can("edit"));
  const now = new Date();
  type Row = (typeof banners)[number];
  const state = (b: Row) => (!b.isPublished ? "disabled" : b.endsAt && b.endsAt <= now ? "expired" : b.startsAt && b.startsAt > now ? "scheduled" : "live");

  const promos = banners.filter((b) => b.position === "hero");
  const defaults = banners.filter((b) => b.position === "hero_default");
  const others = banners.filter((b) => b.position !== "hero" && b.position !== "hero_default");

  const table = (rows: Row[], empty: string, showPosition = false) => (
    <DataTable
      rows={rows}
      rowKey={(r) => String(r._id)}
      empty={empty}
      columns={[
        {
          header: "Banner",
          cell: (r) => (
            <div className="flex min-w-56 items-center gap-3">
              <span className="h-12 w-24 shrink-0 overflow-hidden rounded bg-navy">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {(r.desktopImage || r.mobileImage) && <img src={(r.desktopImage || r.mobileImage)!} alt="" className="size-full object-cover" />}
              </span>
              <div className="min-w-0">
                <p className="font-medium text-navy">{r.heading}</p>
                <p className="line-clamp-1 text-xs text-muted-foreground">{r.link ?? "No destination"}</p>
                {showPosition && <p className="text-xs capitalize text-muted-foreground">{r.position.replace("_", " ")}</p>}
              </div>
            </div>
          ),
        },
        { header: "Schedule", cell: (r) => <span className="text-xs">{r.startsAt ? formatDate(r.startsAt, true) : "Always"} → {r.endsAt ? formatDate(r.endsAt, true) : "No end"}</span> },
        { header: "Status", cell: (r) => <StatusBadge status={state(r)} /> },
        {
          header: "",
          cell: (r) => {
            const id = String(r._id);
            return (
              <div className="flex items-center justify-end gap-1.5">
                {can("edit") && (
                  <>
                    <ActionButton size="icon-xs" variant="ghost" action={moveBannerAction.bind(null, id, "up")}><ArrowUp className="size-3.5" /><span className="sr-only">Move {r.heading} up</span></ActionButton>
                    <ActionButton size="icon-xs" variant="ghost" action={moveBannerAction.bind(null, id, "down")}><ArrowDown className="size-3.5" /><span className="sr-only">Move {r.heading} down</span></ActionButton>
                  </>
                )}
                {can(r.isPublished ? "unpublish" : "publish") && <ActionButton size="xs" action={toggleBannerAction.bind(null, id, !r.isPublished)}>{r.isPublished ? "Disable" : "Enable"}</ActionButton>}
                {can("edit") && <Link href={`${base}/banners?edit=${id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15">Edit</Link>}
                {can("delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteBannerAction.bind(null, id)} confirm={`Delete "${r.heading}"?`} destructive confirmLabel="Delete">Delete</ActionButton>}
              </div>
            );
          },
        },
      ]}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Hero & Promo Banners" description="Festival sales, seasonal offers and other advertisements. Banners appear and disappear on their scheduled dates." actions={can("create") && <LinkButton href={`${base}/banners?edit=new`}><Plus className="size-4" /> New promotion</LinkButton>} />

      {showForm && (
        <Card title={editing ? "Edit banner" : "New banner"} actions={<Link href={`${base}/banners`} className="text-sm text-muted-foreground">Close</Link>}>
          <BannerForm
            key={editing ? String(editing._id) : `new-${position}`}
            position={position}
            destinations={await destinations()}
            initial={editing ? JSON.parse(JSON.stringify({ ...editing, id: String(editing._id), startsAt: toLocalDateTimeInput(editing.startsAt), endsAt: toLocalDateTimeInput(editing.endsAt) })) : undefined}
          />
        </Card>
      )}

      {can("manage_settings") ? (
        <SettingsForms s={JSON.parse(JSON.stringify(settings))} sections={["hero"]} />
      ) : (
        <p className="text-sm text-muted-foreground">Homepage hero: {HERO_MODE_LABELS[settings.hero?.mode ?? "auto"]}.</p>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold text-navy">Homepage hero: promotions</h2>
        {table(promos, "No promotional banners yet. Customers see the default banners below.")}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy">Homepage hero: default banners</h2>
          {defaults.length > 0 && can("create") && <LinkButton variant="outline" href={`${base}/banners?edit=new&position=hero_default`}><Plus className="size-4" /> Add default banner</LinkButton>}
        </div>
        {defaults.length > 0 ? (
          table(defaults, "")
        ) : (
          <Card>
            <div className="grid gap-3 sm:grid-cols-3">
              {SAMPLE_SLIDES.map((s) => (
                <figure key={s.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.desktopImage} alt="" className="aspect-[3/1] w-full rounded-lg object-cover" />
                  <figcaption className="mt-1.5 text-xs text-muted-foreground">{s.heading}</figcaption>
                </figure>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">These built-in samples are in use. Copy them to change the images, text or order.</p>
              {can("create") && can("publish") && <ActionButton action={createDefaultBannersAction}>Customise default banners</ActionButton>}
            </div>
          </Card>
        )}
      </section>

      {others.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold text-navy">Other positions</h2>
          {table(others, "", true)}
        </section>
      )}
    </div>
  );
}
