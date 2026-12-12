"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { ProductForm } from "@/components/loxada/product-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  const decodedId = decodeURIComponent(params?.id || "");
  const { snapshot } = useWorkspace();

  const product = snapshot.products.find((p) => p.id === decodedId);

  if (!product) {
    return (
      <Card className="max-w-lg mx-auto">
        <CardContent className="p-6 space-y-3">
          <p className="text-sm text-muted-foreground">
            Product &ldquo;{decodedId}&rdquo; could not be found in the current
            catalog.
          </p>
          <Link href="/products">
            <Button variant="outline" size="sm">
              Return to Products
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return <ProductForm mode="update" initialProduct={product} />;
}
