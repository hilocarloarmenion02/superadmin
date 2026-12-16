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
import {
  AlertTriangle,
  Boxes,
  History,
  Search,
  SlidersHorizontal,
  Timer,
  Truck,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type InventoryTab = "stock" | "runway" | "movements" | "pos";

interface AdjustTarget {
  targetType: "product" | "variant";
  orgSlug: string;
  externalProductId: string;
  variantId?: string;
  name: string;
  currentStock: number;
}

export default function InventoryPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<InventoryTab>("stock");
  const [visibleProducts, setVisibleProducts] = useState(100);
  const [visibleVariants, setVisibleVariants] = useState(50);
  const [visibleMovements, setVisibleMovements] = useState(50);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const tab = sp.get("tab") as InventoryTab | null;
    if (tab && ["stock", "runway", "movements", "pos"].includes(tab)) {
      setActiveTab(tab);
    }
    if (sp.get("low") === "1") {
      setLowStockOnly(true);
    }
  }, []);
  const [adjusting, setAdjusting] = useState<AdjustTarget | null>(null);
  const [newStockQty, setNewStockQty] = useState("0");
  const [reason, setReason] = useState("Restock audit adjustment");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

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

  const filteredVariants = useMemo(() => {
    const q = search.toLowerCase().trim();
    return snapshot.variants.filter((v) => {
      const isLow = v.stock <= v.reorderThreshold;
      if (lowStockOnly && !isLow) return false;
      if (
        q &&
        !v.productName.toLowerCase().includes(q) &&
        !v.sku.toLowerCase().includes(q) &&
        !v.sizeOrFormat.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.variants, search, lowStockOnly]);

  const totalUnits = physicalProducts.reduce((s, p) => s + p.stockQty, 0);
  const totalReserved = snapshot.variants.reduce(
    (s, v) => s + v.reservedStock,
    0,
  );
  const lowCount = physicalProducts.filter(
    (p) => p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold,
  ).length;
  const supply = snapshot.intelligence?.supplyHealth;
  const filteredMovements = useMemo(() => {
    const q = search.toLowerCase().trim();
    return (snapshot.ops?.inventoryMovements ?? []).filter((m) => {
      if (!q) return true;
      return (
        m.itemName.toLowerCase().includes(q) ||
        m.movementType.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        m.orgSlug.toLowerCase().includes(q)
      );
    });
  }, [snapshot.ops?.inventoryMovements, search]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    setSaving(true);
    setModalError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgSlug: adjusting.orgSlug,
          targetType: adjusting.targetType,
          externalProductId: adjusting.externalProductId,
          variantId: adjusting.variantId,
          productName: adjusting.name,
          newStockQty: Number(newStockQty),
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Failed to update live stock.");
        return;
      }
      setFeedback(data.message || "Stock updated.");
      setAdjusting(null);
      router.refresh();
    } catch {
      setModalError("Network error while updating stock.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Inventory &amp; Stock
        </h1>
        <p className="text-sm text-muted-foreground">
          Physical stock levels and size availability across Manga Print and Merchandise.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tracked Units</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {totalUnits.toLocaleString()} units
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Reserved in Active Checkouts</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {totalReserved.toLocaleString()} reserved
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Low-Stock / Stockout Alerts</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-600 dark:text-amber-400">
            {lowCount.toLocaleString()} alerts
          </CardContent>
        </Card>
      </div>

      {supply && (
        <div className="rounded-lg border bg-card px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Variant Tracking Coverage:</strong>{" "}
            {supply.trackedVariantProducts.toLocaleString()} of{" "}
            {supply.totalMerchProducts.toLocaleString()} Merchandise products have
            size-level `product_variants` ({supply.zeroStockVariants} variants at 0
            stock) •{" "}
            <strong>
              {supply.activePoSuppliers}/{supply.totalRegisteredSuppliers}
            </strong>{" "}
            registered suppliers active in PO history (
            {(supply.avgSupplierLeadDays ?? 0).toFixed(1)}d avg lead time).
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["stock", "Stock & Variants"],
                ["runway", `Stockout Runway (${snapshot.intelligence?.stockoutRunway.length ?? 0})`],
                ["movements", `Movements (${snapshot.ops?.inventoryMovements.length ?? 0})`],
                ["pos", `Supplier POs (${snapshot.ops?.supplierPos.length ?? 0})`],
              ] as [InventoryTab, string][]
            ).map(([id, label]) => (
              <Button
                key={id}
                size="sm"
                variant={activeTab === id ? "default" : "outline"}
                onClick={() => setActiveTab(id)}
                className="h-7 text-xs"
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      )}

      {activeTab === "runway" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Timer className="h-4 w-4 text-amber-500" />
              Days-to-Stockout Runway
            </CardTitle>
            <CardDescription>
              Estimated days remaining based on trailing unit sales velocity across
              tracked physical inventory
            </CardDescription>
          </CardHeader>
          <CardContent>
            {(snapshot.intelligence?.stockoutRunway ?? []).length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Size / Format</th>
                      <th className="py-2 pr-3">Stock</th>
                      <th className="py-2 pr-3">Avg Daily Units</th>
                      <th className="py-2 text-right">Est. Runway</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(snapshot.intelligence?.stockoutRunway ?? []).map((row) => (
                      <tr key={row.sku} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-mono">{row.sku}</td>
                        <td className="py-2 pr-3 font-medium">
                          {row.productName}
                        </td>
                        <td className="py-2 pr-3">{row.sizeOrFormat}</td>
                        <td className="py-2 pr-3 font-mono">{row.stock}</td>
                        <td className="py-2 pr-3 font-mono">
                          {row.avgDailyUnits.toFixed(2)}/d
                        </td>
                        <td className="py-2 text-right">
                          <Badge
                            variant={
                              row.estDaysLeft <= 14 ? "destructive" : "secondary"
                            }
                            className="font-mono text-[10px]"
                          >
                            {row.estDaysLeft}d left
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No fast-depleting SKUs below 90-day runway.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "movements" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-500" />
              Inventory Movement Ledger ({filteredMovements.length.toLocaleString()})
            </CardTitle>
            <CardDescription>
              Historical receipts, sales deductions, adjustments, and transfers from
              Manga &amp; Merchandise Bronze mirrors
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative max-w-md">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter movements by item, type, reason, or org..."
                className="pl-9"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Org</th>
                    <th className="py-2 pr-3">Item / Variant</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Change</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMovements.slice(0, visibleMovements).map((m) => (
                    <tr key={m.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono text-muted-foreground">
                        {m.createdAt.slice(0, 10)}
                      </td>
                      <td className="py-2 pr-3 capitalize">{m.orgSlug}</td>
                      <td className="py-2 pr-3 font-medium">{m.itemName}</td>
                      <td className="py-2 pr-3">
                        <Badge variant="outline" className="text-[10px]">
                          {m.movementType}
                        </Badge>
                      </td>
                      <td
                        className={`py-2 pr-3 font-mono font-semibold ${
                          m.quantityChange >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {m.quantityChange >= 0
                          ? `+${m.quantityChange}`
                          : m.quantityChange}
                      </td>
                      <td className="py-2 text-muted-foreground">{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredMovements.length > visibleMovements && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVisibleMovements((v) => v + 50)}
              >
                Show 50 more
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "pos" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-500" />
              Supplier Purchase Orders &amp; Lead Times (
              {snapshot.ops?.supplierPos.length ?? 0})
            </CardTitle>
            <CardDescription>
              Actual PO receipts, supplier concentration, lead time days, and
              on-time SLA tracking
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">PO Number</th>
                    <th className="py-2 pr-3">Supplier</th>
                    <th className="py-2 pr-3">Ordered</th>
                    <th className="py-2 pr-3">Received</th>
                    <th className="py-2 pr-3">Lead Days</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">PO Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {(snapshot.ops?.supplierPos ?? []).map((po) => (
                    <tr key={po.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono font-medium">
                        {po.poNumber}
                      </td>
                      <td className="py-2 pr-3">{po.supplierName}</td>
                      <td className="py-2 pr-3 font-mono text-muted-foreground">
                        {po.orderedAt.slice(0, 10)}
                      </td>
                      <td className="py-2 pr-3 font-mono text-muted-foreground">
                        {po.receivedAt ? po.receivedAt.slice(0, 10) : "Pending"}
                      </td>
                      <td className="py-2 pr-3 font-mono">
                        {po.leadDays !== null ? `${po.leadDays.toFixed(1)}d` : "—"}
                        {po.isLate && (
                          <Badge
                            variant="destructive"
                            className="ml-1.5 text-[10px]"
                          >
                            Late
                          </Badge>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant="outline" className="text-[10px]">
                          {po.status}
                        </Badge>
                      </td>
                      <td className="py-2 text-right font-mono font-semibold">
                        {money(po.totalCostUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === "stock" && (
        <>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Boxes className="h-4 w-4 text-emerald-500" />
            Product Stock Levels ({filteredProducts.length.toLocaleString()})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by product, SKU, size, or org..."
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
                {filteredProducts.slice(0, visibleProducts).map((p) => {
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
                        {p.orgSlug === "manga" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            title="Adjust live Manga product stock"
                            onClick={() => {
                              setModalError(null);
                              setAdjusting({
                                targetType: "product",
                                orgSlug: p.orgSlug,
                                externalProductId: p.externalId,
                                name: p.name,
                                currentStock: p.stockQty,
                              });
                              setNewStockQty(String(p.stockQty));
                            }}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Via Variants ↓
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredProducts.length > visibleProducts && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Showing {Math.min(visibleProducts, filteredProducts.length)} of{" "}
                {filteredProducts.length} products
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVisibleProducts((v) => v + 100)}
              >
                Show 100 more
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Variant Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Size &amp; Edition Variants ({filteredVariants.length})
          </CardTitle>
          <CardDescription>
            Stock breakdown per size or edition across Merchandise and Manga print editions. Adjust Merchandise stock per size below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Variant SKU</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Size / Edition</th>
                  <th className="py-2 pr-3">Stock</th>
                  <th className="py-2 pr-3">Reserved</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody>
                {filteredVariants.slice(0, visibleVariants).map((v) => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 font-mono">{v.sku}</td>
                    <td className="py-2 pr-3 font-medium">{v.productName}</td>
                    <td className="py-2 pr-3">{v.sizeOrFormat}</td>
                    <td className="py-2 pr-3 font-mono">{v.stock}</td>
                    <td className="py-2 pr-3 font-mono">{v.reservedStock}</td>
                    <td className="py-2 pr-3">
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
                    <td className="py-2 text-right">
                      {v.orgSlug === "merchandise" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2"
                          title="Adjust live Merchandise variant stock"
                          onClick={() => {
                            setModalError(null);
                            setAdjusting({
                              targetType: "variant",
                              orgSlug: v.orgSlug,
                              externalProductId: v.productId,
                              variantId: v.id,
                              name: `${v.productName} (${v.sizeOrFormat})`,
                              currentStock: v.stock,
                            });
                            setNewStockQty(String(v.stock));
                          }}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredVariants.length > visibleVariants && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Showing {Math.min(visibleVariants, filteredVariants.length)} of{" "}
                {filteredVariants.length} variants
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVisibleVariants((v) => v + 50)}
              >
                Show 50 more
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
        </>
      )}

      {adjusting && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">
                Adjust Live Stock: {adjusting.name}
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
                {modalError && (
                  <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                    {modalError}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAdjusting(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Apply Live Adjustment"}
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
