import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { categoryOptions, brandOptions, productOptions } from "@/services/admin-options";
import { getSettings } from "@/services/settings";
import { PageHeader, sp1 } from "@/components/dashboard/ui";
import { PromotionForm } from "@/components/dashboard/marketing-forms";

export const metadata = { title: "New campaign" };

export default async function NewPromotionPage({ params, searchParams }: PageProps<"/[portal]/promotions/new">) {
  const { base, staff } = await dashPage(params, "promotions", "create");
  const kind = sp1(await searchParams, "kind");
  const [products, categories, brands, settings] = await Promise.all([productOptions(), categoryOptions(), brandOptions(), getSettings()]);
  return (
    <div>
      <PageHeader title="New campaign" description="Create a festival offer, special sale or discount campaign." back={{ href: `${base}/promotions`, label: "Promotions" }} />
      <PromotionForm
        initial={{ kind: kind && ["festival", "special", "discount_campaign"].includes(kind) ? kind : "festival" }}
        products={products.map(({ value, label }) => ({ value, label }))}
        categories={categories}
        brands={brands}
        canPublish={hasPermission(staff, "promotions", "publish")}
        approvalRequired={settings.promotions?.requireApproval !== false}
        isSuper={staff.isSuperAdmin}
      />
    </div>
  );
}
