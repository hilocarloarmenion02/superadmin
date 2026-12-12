"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UnifiedProduct } from "@/lib/types";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProductForm({
  mode,
  initialProduct,
  defaultOrgSlug,
}: {
  mode: "create" | "update";
  initialProduct?: UnifiedProduct;
  defaultOrgSlug?: string;
}) {
  const { snapshot } = useWorkspace();
  const router = useRouter();

  const [orgSlug, setOrgSlug] = useState(
    initialProduct?.orgSlug || defaultOrgSlug || "merchandise",
  );
  const [sku, setSku] = useState(initialProduct?.sku || "");
  const [name, setName] = useState(initialProduct?.name || "");
  const [seriesTitle, setSeriesTitle] = useState(
    initialProduct?.seriesTitle || "Asterfall Universe",
  );
  const [category, setCategory] = useState(
    initialProduct?.category || "Hoodies",
  );
  const [formatOrSize, setFormatOrSize] = useState(
    initialProduct?.formatOrSize || "S, M, L, XL",
  );
  const [priceUsd, setPriceUsd] = useState(
    initialProduct ? String(initialProduct.priceUsd) : "45.00",
  );
  const [stockQty, setStockQty] = useState(
    initialProduct ? String(initialProduct.stockQty) : "25",
  );
  const [isActive, setIsActive] = useState(initialProduct?.isActive ?? true);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedOrg = snapshot.organizations.find((o) => o.slug === orgSlug);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          externalId: initialProduct?.externalId,
          orgSlug,
          sku,
          name,
          seriesTitle,
          category,
          formatOrSize,
          priceUsd: Number(priceUsd),
          stockQty: Number(stockQty),
          isActive,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error || "Failed to save product"}`);
        return;
      }
      setFeedback(data.message || "Saved!");
      setTimeout(() => {
        router.push("/products");
        router.refresh();
      }, 600);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <Link href="/products">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back to Products
          </Button>
        </Link>
        <Badge variant="outline">
          {selectedOrg?.connector.writeEnabled
            ? "Write-Through Proxy Active"
            : "Staging & DW Persistence"}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {mode === "create" ? "Add New Product" : `Edit Product: ${initialProduct?.name}`}
          </CardTitle>
          <CardDescription>
            Create or update catalog records across Manga, Anime, or Merchandise
            with audit logging.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Organization</Label>
                <select
                  value={orgSlug}
                  disabled={mode === "update"}
                  onChange={(e) => setOrgSlug(e.target.value)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  {snapshot.organizations.map((o) => (
                    <option key={o.slug} value={o.slug}>
                      {o.code} — {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>SKU</Label>
                <Input
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="ACM-0099"
                />
              </div>
            </div>

            <div>
              <Label>Product / Title Name</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kael Crimson Heavyweight Hoodie"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label>Series / IP</Label>
                <Input
                  value={seriesTitle}
                  onChange={(e) => setSeriesTitle(e.target.value)}
                  placeholder="Asterfall Universe"
                />
              </div>
              <div>
                <Label>Category</Label>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Hoodies / Manga Print"
                />
              </div>
              <div>
                <Label>Sizes / Format</Label>
                <Input
                  value={formatOrSize}
                  onChange={(e) => setFormatOrSize(e.target.value)}
                  placeholder="S, M, L, XL"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Unit Price (USD base)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={priceUsd}
                  onChange={(e) => setPriceUsd(e.target.value)}
                />
              </div>
              <div>
                <Label>Stock Quantity</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label>Description</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional product specification or edition notes"
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Active in catalog</span>
            </label>

            {feedback && (
              <div className="rounded-md border p-3 text-xs bg-muted/40">
                {feedback}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Link href="/products">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : mode === "create"
                    ? "Create Product"
                    : "Save Changes"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
