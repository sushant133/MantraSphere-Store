import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { flashProductOptions } from "@/services/admin-options";
import { getSettings } from "@/services/settings";
import { PageHeader } from "@/components/dashboard/ui";
import { FlashSaleForm } from "@/components/dashboard/marketing-forms";

export const metadata = { title: "New flash sale" };

export default async function NewFlashSalePage({ params }: PageProps<"/[portal]/flash-sales/new">) {
  const { base, staff } = await dashPage(params, "flash_sales", "create");
  const [products, settings] = await Promise.all([flashProductOptions(), getSettings()]);
  return (
    <div>
      <PageHeader title="New flash sale" back={{ href: `${base}/flash-sales`, label: "Flash sales" }} />
      <FlashSaleForm base={base} products={products} canPublish={hasPermission(staff, "flash_sales", "publish")} approvalRequired={settings.promotions?.requireApproval !== false} isSuper={staff.isSuperAdmin} />
    </div>
  );
}
