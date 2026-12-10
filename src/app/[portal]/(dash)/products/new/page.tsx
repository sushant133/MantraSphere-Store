import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { categoryOptions, brandOptions } from "@/services/admin-options";
import { PageHeader } from "@/components/dashboard/ui";
import { ProductForm } from "@/components/dashboard/product-form";

export const metadata = { title: "Add product" };

export default async function NewProductPage({ params }: PageProps<"/[portal]/products/new">) {
  const { base, staff } = await dashPage(params, "products", "create");
  const [categories, brands] = await Promise.all([categoryOptions(), brandOptions()]);
  return (
    <div>
      <PageHeader title="Add product" back={{ href: `${base}/products`, label: "Products" }} />
      <ProductForm base={base} categories={categories} brands={brands} canPublish={hasPermission(staff, "products", "publish")} />
    </div>
  );
}
