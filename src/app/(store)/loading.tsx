import { ProductGridSkeleton } from "@/components/store/product-card";

export default function StoreLoading() {
  return (
    <div className="container-x space-y-6 py-6" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-white" />
      <ProductGridSkeleton count={8} />
    </div>
  );
}
