import { dashPage } from "@/lib/portal";
import { PROMOTION_KINDS, PROMOTION_MODULE, PROMOTION_MODULES, hasPermission, promotionKinds } from "@/lib/permissions";
import { categoryOptions, brandOptions, productOptions } from "@/services/admin-options";
import { getSettings } from "@/services/settings";
import { PageHeader, sp1 } from "@/components/dashboard/ui";
import { PromotionForm } from "@/components/dashboard/marketing-forms";

export const metadata = { title: "New campaign" };

export default async function NewPromotionPage({ params, searchParams }: PageProps<"/[portal]/promotions/new">) {
  const asked = sp1(await searchParams, "kind");
  const kind = PROMOTION_KINDS.find((k) => k === asked);
  const { base, staff } = await dashPage(params, kind ? PROMOTION_MODULE[kind] : PROMOTION_MODULES, "create");
  const kinds = promotionKinds(staff, "create");
  const [products, categories, brands, settings] = await Promise.all([productOptions(), categoryOptions(), brandOptions(), getSettings()]);
  return (
    <div>
      <PageHeader title="New campaign" back={{ href: `${base}/promotions`, label: "Promotions" }} />
      <PromotionForm
        initial={{ kind: kind ?? kinds[0] }}
        kinds={kinds}
        products={products.map(({ value, label }) => ({ value, label }))}
        categories={categories}
        brands={brands}
        publishable={promotionKinds(staff, "publish")}
        canEditBanners={hasPermission(staff, "banners", "edit")}
        approvalRequired={settings.promotions?.requireApproval !== false}
        isSuper={staff.isSuperAdmin}
      />
    </div>
  );
}
