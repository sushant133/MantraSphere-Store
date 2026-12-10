import Link from "next/link";
import { Plus } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { ShippingZone, ShippingProvider, Location } from "@/models/system";
import { formatNPR } from "@/lib/format";
import { getSettings } from "@/services/settings";
import { PageHeader, Card, DataTable, LinkButton, sp1 } from "@/components/dashboard/ui";
import { ZoneForm, ProviderForm, LocationForm } from "@/components/dashboard/content-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { deleteZoneAction, deleteProviderAction, toggleLocationAction } from "@/actions/admin/content";

export const metadata = { title: "Shipping & Delivery" };

export default async function ShippingPage({ params, searchParams }: PageProps<"/[portal]/shipping">) {
  const { base, staff } = await dashPage(params, "shipping");
  const sp = await searchParams;
  const edit = sp1(sp, "edit");
  const editProvider = sp1(sp, "provider");
  const province = sp1(sp, "province");
  await connectDB();
  const [zones, providers, provinces, districts, settings] = await Promise.all([
    ShippingZone.find().sort({ priority: -1, name: 1 }).lean(),
    ShippingProvider.find().sort({ name: 1 }).lean(),
    Location.find({ type: "province" }).sort({ name: 1 }).lean(),
    Location.find({ type: "district" }).sort({ name: 1 }).lean(),
    getSettings(),
  ]);
  const selectedProvince = provinces.find((p) => String(p._id) === province) ?? provinces[0];
  const provDistricts = selectedProvince ? districts.filter((d) => String(d.parent) === String(selectedProvince._id)) : [];
  const munis = await Location.find({ type: "municipality", parent: { $in: provDistricts.map((d) => d._id) } }).sort({ name: 1 }).lean();
  const editingZone = edit && mongoose.isValidObjectId(edit) ? zones.find((z) => String(z._id) === edit) : null;
  const showZoneForm = (edit === "new" && hasPermission(staff, "shipping", "create")) || (editingZone && hasPermission(staff, "shipping", "edit"));
  const editingProvider = editProvider && mongoose.isValidObjectId(editProvider) ? providers.find((p) => String(p._id) === editProvider) : null;
  const canLoc = hasPermission(staff, "shipping", "manage_settings");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Shipping & Delivery"
        description={`Location-based delivery fees. Fallback fee ${formatNPR(settings.shipping?.defaultFee ?? 150)}${settings.shipping?.freeShippingAbove ? `, free above ${formatNPR(settings.shipping.freeShippingAbove)}` : ""} (change in Settings).`}
        actions={hasPermission(staff, "shipping", "create") && <LinkButton href={`${base}/shipping?edit=new`}><Plus className="size-4" /> New delivery zone</LinkButton>}
      />
      {showZoneForm && (
        <Card title={editingZone ? `Edit ${editingZone.name}` : "New delivery zone"} actions={<Link href={`${base}/shipping`} className="text-sm text-muted-foreground">Close</Link>}>
          <ZoneForm
            provinces={provinces.map((p) => p.name)}
            districts={districts.map((d) => d.name)}
            initial={editingZone ? { id: String(editingZone._id), name: editingZone.name, provinces: editingZone.provinces, districts: editingZone.districts, fee: editingZone.fee, freeAbove: editingZone.freeAbove, estimatedDays: editingZone.estimatedDays ?? undefined, priority: editingZone.priority, isActive: editingZone.isActive } : undefined}
          />
        </Card>
      )}
      <Card title="Delivery zones" description="The highest-priority active zone matching the customer's province/district sets the fee.">
        <DataTable
          rows={zones}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Zone", cell: (r) => <span className="font-medium text-navy">{r.name}</span> },
            { header: "Coverage", cell: (r) => <span className="text-xs">{r.districts.length ? r.districts.join(", ") : r.provinces.length ? r.provinces.join(", ") : "All of Nepal"}</span> },
            { header: "Fee", cell: (r) => formatNPR(r.fee) },
            { header: "Free above", cell: (r) => (r.freeAbove ? formatNPR(r.freeAbove) : "—") },
            { header: "ETA", cell: (r) => r.estimatedDays ?? "—" },
            { header: "Priority", cell: (r) => r.priority },
            { header: "Status", cell: (r) => <StatusBadge status={r.isActive ? "active" : "inactive"} /> },
            {
              header: "",
              cell: (r) => (
                <div className="flex justify-end gap-1.5">
                  {hasPermission(staff, "shipping", "edit") && <Link href={`${base}/shipping?edit=${r._id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15">Edit</Link>}
                  {hasPermission(staff, "shipping", "delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteZoneAction.bind(null, String(r._id))} confirm="Delete zone?" destructive confirmLabel="Delete">Delete</ActionButton>}
                </div>
              ),
            },
          ]}
          empty="No zones — the default fee applies everywhere."
        />
      </Card>
      <Card title="Shipping providers (couriers)">
        {(hasPermission(staff, "shipping", "create") || editingProvider) && (
          <div className="mb-4">
            <ProviderForm initial={editingProvider ? { id: String(editingProvider._id), name: editingProvider.name, phone: editingProvider.phone ?? undefined, trackingUrlTemplate: editingProvider.trackingUrlTemplate ?? undefined, isActive: editingProvider.isActive } : undefined} />
          </div>
        )}
        <DataTable
          rows={providers}
          rowKey={(r) => String(r._id)}
          columns={[
            { header: "Courier", cell: (r) => r.name },
            { header: "Phone", cell: (r) => r.phone ?? "—" },
            { header: "Tracking URL", cell: (r) => <span className="font-mono text-xs">{r.trackingUrlTemplate ?? "—"}</span> },
            { header: "Status", cell: (r) => <StatusBadge status={r.isActive ? "active" : "inactive"} /> },
            {
              header: "",
              cell: (r) => (
                <div className="flex justify-end gap-1.5">
                  {hasPermission(staff, "shipping", "edit") && <Link href={`${base}/shipping?provider=${r._id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15">Edit</Link>}
                  {hasPermission(staff, "shipping", "delete") && <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteProviderAction.bind(null, String(r._id))} confirm="Delete courier?" destructive confirmLabel="Delete">Delete</ActionButton>}
                </div>
              ),
            },
          ]}
          empty="No couriers yet."
        />
      </Card>
      <Card title="Provinces, districts & municipalities" description="Powers the checkout address dropdowns.">
        {canLoc && (
          <div className="mb-5">
            <LocationForm provinces={provinces.map((p) => ({ id: String(p._id), name: p.name }))} districts={districts.map((d) => ({ id: String(d._id), name: d.name }))} />
          </div>
        )}
        <div className="mb-3 flex flex-wrap gap-2">
          {provinces.map((p) => (
            <Link key={String(p._id)} href={`${base}/shipping?province=${p._id}`} className={`rounded-full px-3 py-1 text-xs ring-1 ${String(p._id) === String(selectedProvince?._id) ? "bg-navy text-white ring-navy" : "ring-navy/15"}`}>
              {p.name}
            </Link>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {provDistricts.map((d) => (
            <div key={String(d._id)} className="rounded-lg border p-3 text-sm">
              <div className="flex items-center justify-between">
                <b className={d.isActive ? "text-navy" : "text-muted-foreground line-through"}>{d.name}</b>
                {canLoc && <ActionButton size="xs" variant="ghost" action={toggleLocationAction.bind(null, String(d._id), !d.isActive)}>{d.isActive ? "Disable" : "Enable"}</ActionButton>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {munis.filter((m) => String(m.parent) === String(d._id)).map((m) => `${m.name}${m.wards ? ` (${m.wards} wards)` : ""}`).join(", ") || "No municipalities added — customers can type theirs."}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
