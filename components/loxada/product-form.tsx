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
  defaultSeriesTitle,
}: {
  mode: "create" | "update";
  initialProduct?: UnifiedProduct;
  defaultOrgSlug?: string;
  defaultSeriesTitle?: string;
}) {
  const { snapshot } = useWorkspace();
  const router = useRouter();

  const [orgSlug, setOrgSlug] = useState(
    initialProduct?.orgSlug || defaultOrgSlug || "merchandise",
  );
  const [sku, setSku] = useState(initialProduct?.sku || "");
  const [name, setName] = useState(initialProduct?.name || "");
  const [seriesTitle, setSeriesTitle] = useState(
    initialProduct?.seriesTitle || defaultSeriesTitle || "",
  );
  const [category, setCategory] = useState(
    initialProduct?.category || (orgSlug === "anime" ? "Action / Drama" : orgSlug === "manga" ? "Manga" : "Hoodies"),
  );
  const [formatOrSize, setFormatOrSize] = useState(
    initialProduct?.formatOrSize || (orgSlug === "manga" ? "Manga" : orgSlug === "anime" ? "HD Stream" : "S, M, L, XL"),
  );
  const [priceUsd, setPriceUsd] = useState(
    initialProduct ? String(initialProduct.priceUsd) : "25.00",
  );
  const [stockQty, setStockQty] = useState(
    initialProduct ? String(initialProduct.stockQty) : "25",
  );
  const [releaseYear, setReleaseYear] = useState(
    initialProduct?.raw?.release_year ? String(initialProduct.raw.release_year) : String(new Date().getFullYear()),
  );
  const [rating, setRating] = useState(
    initialProduct?.raw?.rating !== undefined ? String(initialProduct.raw.rating) : "8.5",
  );
  const [featured, setFeatured] = useState(
    Boolean(initialProduct?.raw?.featured),
  );
  const [isActive, setIsActive] = useState(initialProduct?.isActive ?? true);
  const [description, setDescription] = useState(
    typeof initialProduct?.raw?.synopsis === "string"
      ? initialProduct.raw.synopsis
      : typeof initialProduct?.raw?.description === "string"
        ? initialProduct.raw.description
        : "",
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedOrg = snapshot.organizations.find((o) => o.slug === orgSlug);
  const isAnime = orgSlug === "anime";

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
          seriesTitle: seriesTitle || name,
          category,
          formatOrSize: isAnime ? "HD Stream" : formatOrSize,
          priceUsd: isAnime ? 0 : Number(priceUsd),
          stockQty: isAnime ? 0 : Number(stockQty),
          isActive,
          description,
          releaseYear: isAnime && releaseYear ? Number(releaseYear) : null,
          rating: isAnime && rating ? Number(rating) : null,
          featured: isAnime ? featured : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error || "Failed to save product"}`);
        return;
      }
      setFeedback(data.message || "Saved!");
      if (data.writeThroughApplied || mode === "create") {
        setTimeout(() => {
          router.push("/products");
          router.refresh();
        }, 700);
      }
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
            ? "Direct Store Sync Active"
            : "Local Save Mode"}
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
          {mode === "update" &&
            initialProduct?.source === "live_supabase" &&
            !selectedOrg?.connector.writeEnabled && (
              <div className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                Direct Store Sync is currently turned off for {selectedOrg?.name || orgSlug}. Enable it in{" "}
                <Link href="/orgs" className="underline font-medium">
                  Connections &amp; Sync
                </Link>{" "}
                to push edits straight to the live department store.
              </div>
            )}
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
              <Label>{isAnime ? "Anime Title Name" : "Product / Title Name"}</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  isAnime
                    ? "e.g. Attack on Titan"
                    : orgSlug === "manga"
                      ? "e.g. Chainsaw Man Vol. 1"
                      : "e.g. Loxada Heavyweight Hoodie"
                }
              />
            </div>

            {isAnime ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <Label>Genres (Display)</Label>
                    <Input
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="e.g. Action / Fantasy"
                    />
                  </div>
                  <div>
                    <Label>Release Year</Label>
                    <Input
                      type="number"
                      min={1980}
                      max={2035}
                      value={releaseYear}
                      onChange={(e) => setReleaseYear(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Rating (0–10)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min={0}
                      max={10}
                      value={rating}
                      onChange={(e) => setRating(e.target.value)}
                    />
                  </div>
                </div>
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  Anime titles track name, synopsis, release year, rating, and featured placement; revenue comes from streaming subscriptions with no physical inventory.
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                  />
                  <span>Featured anime title</span>
                </label>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <Label>Series / IP</Label>
                    <Input
                      value={seriesTitle}
                      onChange={(e) => setSeriesTitle(e.target.value)}
                      placeholder="e.g. One Piece / Original IP"
                    />
                  </div>
                  <div>
                    <Label>{orgSlug === "manga" ? "Genre / Category" : "Category"}</Label>
                    <Input
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder={orgSlug === "manga" ? "Shonen / Light Novel" : "Hoodies / Apparel"}
                    />
                  </div>
                  <div>
                    <Label>{orgSlug === "manga" ? "Format (Manga / Light Novel / Merchandise)" : "Sizes / Format"}</Label>
                    <Input
                      value={formatOrSize}
                      onChange={(e) => setFormatOrSize(e.target.value)}
                      placeholder={orgSlug === "manga" ? "Manga" : "S, M, L, XL"}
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
              </>
            )}

            <div>
              <Label>{isAnime ? "Synopsis" : "Description / Synopsis"}</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isAnime ? "Anime series synopsis" : "Optional product specification or synopsis"}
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
