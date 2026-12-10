import { StoreHeader } from "@/components/store/header";
import { StoreFooter } from "@/components/store/footer";

// Storefront pages read live promotions, carts and sessions on every request.
export const dynamic = "force-dynamic";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <StoreHeader />
      <main className="flex-1 bg-surface/60">{children}</main>
      <StoreFooter />
    </>
  );
}
