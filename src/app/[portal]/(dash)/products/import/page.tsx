import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { PageHeader, Card, LinkButton } from "@/components/dashboard/ui";
import { ProductImportForm } from "@/components/dashboard/import-form";

export const metadata = { title: "Bulk import products" };

export default async function ImportPage({ params }: PageProps<"/[portal]/products/import">) {
  const { base, staff } = await dashPage(params, "products", "import");
  return (
    <div className="space-y-6">
      <PageHeader title="Bulk import products" back={{ href: `${base}/products`, label: "Products" }} />
      <Card title="1. Prepare your file" description="Excel (.xlsx) or CSV with a header row. Existing SKUs are updated; new SKUs are created.">
        <div className="overflow-x-auto">
          <table className="text-xs">
            <tbody>
              {[
                ["sku *", "Unique product code"],
                ["name *", "Product name"],
                ["category_slug *", "Slug of an existing category (e.g. kitchen-appliances)"],
                ["brand", "Brand name (created if it doesn't exist)"],
                ["regular_price *", "MRP in NPR"],
                ["selling_price *", "Must be ≤ regular_price"],
                ["discount_price, cost_price", "Optional numbers"],
                ["stock", "Quantity (changes are logged in inventory history)"],
                ["status", "draft or published"],
                ["short_description, tags", "Text; tags comma-separated"],
                ["image_urls", "https URLs separated by |"],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td className="py-1 pr-6 font-mono font-semibold text-navy">{k}</td>
                  <td className="py-1 text-muted-foreground">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {hasPermission(staff, "products", "export") && (
          <div className="mt-4">
            <LinkButton variant="outline" href="/api/admin/export/products">Download current products as template</LinkButton>
          </div>
        )}
      </Card>
      <Card title="2. Upload">
        <ProductImportForm />
      </Card>
    </div>
  );
}
