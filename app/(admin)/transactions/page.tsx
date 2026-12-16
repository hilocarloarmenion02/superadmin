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
import { UnifiedTransaction } from "@/lib/types";
import { Download, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export default function TransactionsPage() {
  const { snapshot, money } = useWorkspace();
  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTx, setSelectedTx] = useState<UnifiedTransaction | null>(null);
  const [visibleCount, setVisibleCount] = useState(100);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const org = sp.get("org");
    const status = sp.get("status");
    const q = sp.get("q");
    if (org) setOrgFilter(org);
    if (status) setStatusFilter(status);
    if (q) setSearch(q);
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return snapshot.transactions.filter((t) => {
      if (orgFilter !== "all" && t.orgSlug !== orgFilter) return false;
      if (statusFilter !== "all" && t.txStatus !== statusFilter) return false;
      if (
        q &&
        !t.externalTxId.toLowerCase().includes(q) &&
        !t.customerName.toLowerCase().includes(q) &&
        !t.productName.toLowerCase().includes(q) &&
        !t.titleName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.transactions, search, orgFilter, statusFilter]);

  const totalVolume = filtered.reduce((s, t) => s + t.totalAmountUsd, 0);
  const avgOrder = totalVolume / Math.max(filtered.length, 1);

  const exportCsv = () => {
    const header = [
      "TX_ID",
      "Organization",
      "Customer",
      "Title_Series",
      "Product",
      "Qty",
      "Unit_Price_USD",
      "Total_USD",
      "Payment_Method",
      "Payment_Status",
      "Status",
      "Date",
    ];
    const rows = filtered.map((t) => [
      t.externalTxId,
      t.orgName,
      t.customerName,
      t.titleName,
      t.productName,
      t.quantity,
      t.unitPriceUsd,
      t.totalAmountUsd,
      t.paymentMethod,
      t.paymentStatus,
      t.txStatus,
      t.txDate,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "loxada-transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Orders &amp; Sales
          </h1>
          <p className="text-sm text-muted-foreground">
            All customer orders and line items across your three businesses.
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv} className="gap-1.5">
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Sales Volume</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {money(totalVolume)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Order Items</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {filtered.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average Item Value</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {money(avgOrder)}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Order History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search TX ID, customer, product, or IP..."
                className="pl-9"
              />
            </div>
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Organizations</option>
              {snapshot.organizations.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.code} — {o.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2.5 pr-3">TX ID</th>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Organization</th>
                  <th className="py-2.5 pr-3">Customer</th>
                  <th className="py-2.5 pr-3">Product / Item</th>
                  <th className="py-2.5 pr-3">Qty</th>
                  <th className="py-2.5 pr-3">Payment</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, visibleCount).map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className="border-b last:border-0 hover:bg-muted/40 cursor-pointer"
                  >
                    <td className="py-2.5 pr-3 font-mono font-medium">
                      {tx.externalTxId}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {tx.txDate.slice(0, 10)}
                    </td>
                    <td className="py-2.5 pr-3">{tx.orgName}</td>
                    <td className="py-2.5 pr-3">{tx.customerName}</td>
                    <td className="py-2.5 pr-3">{tx.productName}</td>
                    <td className="py-2.5 pr-3">{tx.quantity}</td>
                    <td className="py-2.5 pr-3">
                      {tx.paymentMethod} ({tx.paymentStatus})
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant="outline">{tx.txStatus}</Badge>
                    </td>
                    <td className="py-2.5 text-right font-semibold">
                      {money(tx.totalAmountUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > visibleCount && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Showing {Math.min(visibleCount, filtered.length)} of{" "}
                {filtered.length} order items
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setVisibleCount((v) => v + 100)}
                >
                  Show 100 more
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setVisibleCount(filtered.length)}
                >
                  Show all
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedTx && (() => {
        const txShipments = (snapshot.ops?.shipments ?? []).filter(
          (s) => s.orderNumber === selectedTx.externalTxId,
        );
        const txEvents = (snapshot.ops?.orderStatusEvents ?? []).filter(
          (e) => e.orderNumber === selectedTx.externalTxId,
        );
        const txReturns = (snapshot.ops?.returnsRefunds ?? []).filter(
          (r) => r.orderId === selectedTx.externalTxId,
        );
        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <Card className="w-full max-w-xl max-h-[85vh] overflow-y-auto">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg">
                    Transaction {selectedTx.externalTxId}
                  </CardTitle>
                  <CardDescription>{selectedTx.orgName}</CardDescription>
                </div>
                <button onClick={() => setSelectedTx(null)}>
                  <X className="h-4 w-4" />
                </button>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-2">
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">Product</span>
                    <span className="font-medium text-right">
                      {selectedTx.productName}
                    </span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">Series / IP</span>
                    <span>{selectedTx.titleName}</span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">Customer</span>
                    <span>{selectedTx.customerName}</span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">
                      Quantity × Unit
                    </span>
                    <span>
                      {selectedTx.quantity} × {money(selectedTx.unitPriceUsd)}
                    </span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">Payment</span>
                    <span>
                      {selectedTx.paymentMethod} ({selectedTx.paymentStatus})
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 font-bold">
                    <span>Total</span>
                    <span>{money(selectedTx.totalAmountUsd)}</span>
                  </div>
                </div>

                {/* Shipment & Carrier Tracking */}
                <div className="rounded-lg border p-3 space-y-2 text-xs">
                  <div className="font-semibold text-foreground">
                    Shipment &amp; Delivery Wait Time
                  </div>
                  {txShipments.length > 0 ? (
                    txShipments.map((sh) => (
                      <div key={sh.id} className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {sh.carrier} ({sh.trackingNumber || "No tracking #"})
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {sh.status}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground">
                          Wait: {sh.waitDaysTotal !== null ? `${sh.waitDaysTotal}d total` : "In progress"}{" "}
                          {sh.transitDays !== null ? `• Transit ${sh.transitDays}d` : ""}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground">
                      No carrier shipment record attached to this line item.
                    </p>
                  )}
                </div>

                {/* Order Lifecycle Timeline */}
                {txEvents.length > 0 && (
                  <div className="rounded-lg border p-3 space-y-2 text-xs">
                    <div className="font-semibold text-foreground">
                      Order Lifecycle Timeline ({txEvents.length})
                    </div>
                    <div className="space-y-1.5">
                      {txEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between border-b last:border-0 pb-1"
                        >
                          <span>
                            {ev.fromStatus ? `${ev.fromStatus} → ` : ""}
                            <strong>{ev.toStatus}</strong>
                            {ev.reason ? ` (${ev.reason})` : ""}
                          </span>
                          <span className="text-muted-foreground font-mono text-[11px]">
                            {ev.createdAt.slice(0, 10)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Returns & Refunds */}
                {txReturns.length > 0 && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 space-y-1.5 text-xs">
                    <div className="font-semibold text-rose-600 dark:text-rose-400">
                      Returns &amp; Refunds ({txReturns.length})
                    </div>
                    {txReturns.map((ret) => (
                      <div
                        key={ret.id}
                        className="flex items-center justify-between"
                      >
                        <span>
                          {ret.reason} ({ret.status})
                          {ret.restock ? " • Restocked" : ""}
                        </span>
                        <span className="font-mono font-semibold">
                          -{money(ret.refundAmountUsd)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        );
      })()}
    </div>
  );
}
