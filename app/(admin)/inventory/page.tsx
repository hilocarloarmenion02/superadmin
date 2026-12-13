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
import { AlertTriangle, Boxes, Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export default function InventoryPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [adjusting, setAdjusting] = useState<UnifiedProduct | null>(null);
  const [newStockQty, setNewStockQty] = useState("0");
  const [reason, setReason] = useState("Restock audit adjustment");
  const [saving, setSaving] = useState(false);

  const physicalProducts = useMemo(
    () => snapshot.products.filter((p) => p.orgSlug !== "anime"),
    [snapshot.products],
  );

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return physicalProducts.filter((p) => {
      const isLow = p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold;
      if (lowStockOnly && !isLow) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.orgName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [physicalProducts, search, lowStockOnly]);

  const totalUnits = physicalProducts.reduce((s, p) => s + p.stockQty, 0);
  const totalReserved = snapshot.variants.reduce(
    (s, v) => s + v.reservedStock,
    0,
  );
  const lowCount = physicalProducts.filter(
    (p) => p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold,
  ).length;

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    setSaving(true);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgSlug: adjusting.orgSlug,
          externalProductId: adjusting.externalId,
          productName: adjusting.name,
          newStockQty: Number(newStockQty),
          reason,
        }),
      });
      if (res.ok) {
        setAdjusting(null);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Inventory &amp; Resource Monitor
        </h1>
        <p className="text-sm text-muted-foreground">
          Live variant stock from Merchandise <code>product_variants</code> +
          Manga print branch stock feeding <code>fact_inventory_snapshot</code>.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tracked Units</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {totalUnits.toLocaleString()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Reserved in Active Checkouts</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {totalReserved.toLocaleString()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Low-Stock / Stockout Alerts</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-600 dark:text-amber-400">
            {lowCount}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Boxes className="h-4 w-4 text-emerald-500" />
            Product Stock Levels
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by product, SKU, or org..."
                className="pl-9"
              />
            </div>
            <Button
              variant={lowStockOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setLowStockOnly((v) => !v)}
              className="gap-1.5"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Low Stock Only ({lowCount})
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2.5 pr-3">SKU</th>
                  <th className="py-2.5 pr-3">Product</th>
                  <th className="py-2.5 pr-3">Organization</th>
                  <th className="py-2.5 pr-3">On Hand</th>
                  <th className="py-2.5 pr-3">Reserved</th>
                  <th className="py-2.5 pr-3">Threshold</th>
                  <th className="py-2.5 pr-3">Value</th>
                  <th className="py-2.5 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => {
                  const isLow =
                    p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold;
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 font-mono">{p.sku}</td>
                      <td className="py-2.5 pr-3 font-medium">{p.name}</td>
                      <td className="py-2.5 pr-3">{p.orgName}</td>
                      <td className="py-2.5 pr-3 font-mono">
                        <span
                          className={
                            isLow
                              ? "text-amber-600 dark:text-amber-400 font-bold"
                              : ""
                          }
                        >
                          {p.stockQty}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{p.reservedQty}</td>
                      <td className="py-2.5 pr-3 font-mono">
                        {p.reorderThreshold}
                      </td>
                      <td className="py-2.5 pr-3">
                        {money(p.priceUsd * p.stockQty)}
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2"
                          onClick={() => {
                            setAdjusting(p);
                            setNewStockQty(String(p.stockQty));
                          }}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Variant Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Live Size / Branch Variants ({snapshot.variants.length})
          </CardTitle>
          <CardDescription>
            Granular variant stock pulled directly from Merchandise{" "}
            <code>product_variants</code> and Manga branches.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Variant SKU</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Size / Branch</th>
                  <th className="py-2 pr-3">Stock</th>
                  <th className="py-2 pr-3">Reserved</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.variants.slice(0, 25).map((v) => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 font-mono">{v.sku}</td>
                    <td className="py-2 pr-3 font-medium">{v.productName}</td>
                    <td className="py-2 pr-3">{v.sizeOrFormat}</td>
                    <td className="py-2 pr-3 font-mono">{v.stock}</td>
                    <td className="py-2 pr-3 font-mono">{v.reservedStock}</td>
                    <td className="py-2 text-right">
                      <Badge
                        variant={
                          v.stock <= v.reorderThreshold
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {v.stock === 0
                          ? "Stockout"
                          : v.stock <= v.reorderThreshold
                            ? "Low"
                            : "Healthy"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {adjusting && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">
                Adjust Stock: {adjusting.name}
              </CardTitle>
              <button onClick={() => setAdjusting(null)}>
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdjust} className="space-y-4">
                <div>
                  <Label>New Stock Quantity</Label>
                  <Input
                    type="number"
                    min={0}
                    required
                    value={newStockQty}
                    onChange={(e) => setNewStockQty(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Audit Reason</Label>
                  <Input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAdjusting(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Apply Adjustment"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
