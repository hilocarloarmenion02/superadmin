"use client";

import { ProductForm } from "@/components/loxada/product-form";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function NewProductInner() {
  const searchParams = useSearchParams();
  const org = searchParams.get("org") || undefined;
  const series = searchParams.get("series") || undefined;
  return <ProductForm mode="create" defaultOrgSlug={org} defaultSeriesTitle={series} />;
}

export default function NewProductPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading form...</div>}>
      <NewProductInner />
    </Suspense>
  );
}
