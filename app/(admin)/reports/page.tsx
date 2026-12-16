"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { StackedShareBar, WaterfallBridgeSvg } from "@/components/loxada/charts";
import { AnalyticsVerdict } from "@/components/loxada/verdict-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  filterTransactionsByTimeframe,
  isRealizedTransaction,
  TimeframeKey,
} from "@/lib/dw/olap";
import {
  Building2,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";

type ReportTab = "consolidated" | "monthly" | "units";

export default function ReportsPage() {
  const { snapshot, currency, money } = useWorkspace();
  const [tab, setTab] = useState<ReportTab>("consolidated");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");

  const intel = snapshot.intelligence;
  const wf = intel?.waterfall;
  const supply = intel?.supplyHealth;
  const audience = intel?.audienceHealth;

  const scopedTxs = useMemo(
    () => filterTransactionsByTimeframe(snapshot.transactions, timeframe),
    [snapshot.transactions, timeframe],
  );
  const realizedTxs = useMemo(
    () => scopedTxs.filter((t) => isRealizedTransaction(t)),
    [scopedTxs],
  );

  const unitSummaries = useMemo(() => {
    return snapshot.organizations.map((org) => {
      const orgCatalog = snapshot.products.filter(
        (p) => p.orgSlug === org.slug,
      );
      const orgRealized = realizedTxs.filter((t) => t.orgSlug === org.slug);
      const orgCancelled = scopedTxs.filter(
        (t) => t.orgSlug === org.slug && t.txStatus === "cancelled",
      );
      const storeRevUsd = orgRealized.reduce((s, t) => s + t.totalAmountUsd, 0);
      const subsMrrUsd =
        org.slug === "anime"
          ? snapshot.subscriptionFacts
              .filter((f) => f.activeCount > 0)
              .reduce((s, f) => s + f.mrrUsd, 0)
          : 0;
      const unitsSold = orgRealized.reduce((s, t) => s + t.quantity, 0);
      return {
        org,
        catalogCount: orgCatalog.length,
        realizedUsd: storeRevUsd + subsMrrUsd,
        orderCount: orgRealized.length,
        cancelledCount: orgCancelled.length,
        unitsSold,
      };
    });
  }, [snapshot, realizedTxs, scopedTxs]);

  const waterfallSteps = useMemo(() => {
    if (!wf) return [];
    return [
      {
        label: "Gross Realized",
        amount: wf.grossRealizedUsd,
        kind: "start" as const,
      },
      { label: "- COGS", amount: -wf.cogsUsd, kind: "minus" as const },
      { label: "- OpEx", amount: -wf.opExUsd, kind: "minus" as const },
      {
        label: "- Returns",
        amount: -wf.returnsRefundsUsd,
        kind: "minus" as const,
      },
      {
        label: "Net Profit",
        amount: wf.netProfitUsd,
        kind: "end" as const,
      },
    ];
  }, [wf]);

  const exportConsolidatedCsv = () => {
    const rate = currency === "PHP" ? snapshot.settings.usdToPhpRate : 1;
    const conv = (usd: number) => (usd * rate).toFixed(2);
    const lines: string[] = [
      `LOXADA ENTERPRISE EXECUTIVE REPORT (${currency})`,
      `Generated At,${new Date().toISOString()}`,
      `Data Mode,${intel?.dataMode === "warehouse" ? "DW Archive" : "Live Sync"}`,
      "",
      "SECTION 1: CONSOLIDATED P&L BRIDGE (ALL-TIME REALIZED)",
      `Metric,Amount (${currency}),Notes`,
      `Gross Realized Sales,${conv(wf?.grossRealizedUsd ?? 0)},Store realized sales + approved Anime payments`,
      `Product Acquisition Cost (COGS),-${conv(wf?.cogsUsd ?? 0)},Manga unit cost + Merchandise PO unit cost`,
      `Operating Expenses (OpEx),-${conv(wf?.opExUsd ?? 0)},Printing / Marketing / Hosting / Shipping / Royalties`,
      `Returns & Refunds,-${conv(wf?.returnsRefundsUsd ?? 0)},${wf?.returnsCount ?? 0} processed returns & refunds`,
      `Net Profit,${conv(wf?.netProfitUsd ?? 0)},${(wf?.netMarginPct ?? 0).toFixed(1)}% net margin`,
      `Cancelled Order Leakage,${conv(wf?.cancelledLostUsd ?? 0)},${wf?.cancelledCount ?? 0} cancelled order items`,
      "",
      "SECTION 2: BUSINESS UNIT SUMMARY",
      `Code,Organization,Status,Catalog Items,Orders (${timeframe}),Units Sold,Realized Revenue (${currency})`,
      ...unitSummaries.map((u) =>
        [
          u.org.code,
          `"${u.org.name.replace(/"/g, '""')}"`,
          u.org.status,
          u.catalogCount,
          u.orderCount,
          u.unitsSold,
          conv(u.realizedUsd),
        ].join(","),
      ),
      "",
      "SECTION 3: MONTHLY WAIT TIME RETURN % AND NET PROFIT",
      `Month,Orders,Avg Delivery Wait (Days),Avg PO Lead (Days),Cancel+Return %,OpEx & Returns (${currency}),Net Profit (${currency}),Health Status`,
      ...(intel?.monthlyOps ?? []).map((m) =>
        [
          m.month,
          m.orders,
          m.avgWaitDays !== null ? m.avgWaitDays.toFixed(1) : "",
          m.avgLeadDays !== null ? m.avgLeadDays.toFixed(1) : "",
          `${m.cancelReturnPct.toFixed(1)}%`,
          conv(m.opExAndReturnsUsd),
          conv(m.netProfitUsd),
          m.statusFlag.toUpperCase(),
        ].join(","),
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `loxada-executive-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Executive Management Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Consolidated P&amp;L statements, monthly operational exception
            ledgers, and printable CSV exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1 text-xs">
            {(
              [
                ["all", "All Time"],
                ["ytd", "2026 YTD"],
                ["90d", "Last 90d"],
                ["30d", "Last 30d"],
              ] as [TimeframeKey, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTimeframe(k)}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  timeframe === k
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={exportConsolidatedCsv}
            className="gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Export P&amp;L CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      </div>

      {/* Clean Non-Duplicate Report Navigation */}
      <div className="flex flex-wrap gap-2 border-b pb-3 print:hidden">
        {(
          [
            ["consolidated", "Company P&L Summary"],
            ["monthly", "Monthly Wait-Time & Margin"],
            ["units", "By Business Unit & OpEx"],
          ] as [ReportTab, string][]
        ).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? "default" : "ghost"}
            onClick={() => setTab(id)}
            className="text-xs"
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "consolidated" && (
        <div className="space-y-6">
          {wf && (
            <AnalyticsVerdict
              level={wf.netMarginPct >= 20 ? "good" : "watch"}
              headline={`Company keeps ${wf.netMarginPct.toFixed(1)}% (${money(wf.netProfitUsd)}) out of ${money(wf.grossRealizedUsd)} realized sales`}
              detail={`Direct COGS absorbs ${money(wf.cogsUsd)}, Manga operating expenses take ${money(wf.opExUsd)}, and returns/refunds reduce realized cash by ${money(wf.returnsRefundsUsd)}.`}
            />
          )}

          {wf && wf.grossRealizedUsd > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Where Every Peso Collected Goes (Share Breakdown)
                </CardTitle>
                <CardDescription className="text-xs">
                  Visual ratio of cost of goods, expenses, returns, and net profit kept
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StackedShareBar
                  valueFormatter={money}
                  segments={[
                    {
                      label: "Profit Kept",
                      value: Math.max(0, wf.netProfitUsd),
                      colorClass: "bg-emerald-500",
                    },
                    {
                      label: "Item Cost (COGS)",
                      value: wf.cogsUsd,
                      colorClass: "bg-indigo-500",
                    },
                    {
                      label: "Operating Expenses",
                      value: wf.opExUsd,
                      colorClass: "bg-amber-500",
                    },
                    {
                      label: "Returns & Refunds",
                      value: wf.returnsRefundsUsd,
                      colorClass: "bg-rose-500",
                    },
                  ]}
                />
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
                  Consolidated Profit &amp; Loss Statement
                </CardTitle>
                <CardDescription>
                  All-time realized sales less direct COGS, operating expenses,
                  and returns
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between border-b pb-2 font-semibold">
                  <span>Gross Realized Revenue</span>
                  <span>{money(wf?.grossRealizedUsd ?? 0)}</span>
                </div>
                <div className="flex justify-between border-b pb-2 text-muted-foreground">
                  <span>Less: Direct COGS (Manga Print + Merch POs)</span>
                  <span>-{money(wf?.cogsUsd ?? 0)}</span>
                </div>
                <div className="flex justify-between border-b pb-2 text-muted-foreground">
                  <span>Less: Manga Operating Expenses</span>
                  <span>-{money(wf?.opExUsd ?? 0)}</span>
                </div>
                <div className="flex justify-between border-b pb-2 text-muted-foreground">
                  <span>
                    Less: Returns &amp; Refunds ({wf?.returnsCount ?? 0} cases)
                  </span>
                  <span>-{money(wf?.returnsRefundsUsd ?? 0)}</span>
                </div>
                <div className="flex justify-between pt-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  <span>
                    Realized Net Profit ({(wf?.netMarginPct ?? 0).toFixed(1)}%
                    margin)
                  </span>
                  <span>{money(wf?.netProfitUsd ?? 0)}</span>
                </div>
                <div className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  Excluded Cancelled Orders:{" "}
                  {(wf?.cancelledCount ?? 0).toLocaleString()} items totaling{" "}
                  {money(wf?.cancelledLostUsd ?? 0)} in uncollected demand.
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="text-base">
                  Gross-to-Net Waterfall Bridge
                </CardTitle>
                <CardDescription>
                  Visual margin compression from store sales to retained net
                  income
                </CardDescription>
              </CardHeader>
              <CardContent>
                {waterfallSteps.length > 0 ? (
                  <WaterfallBridgeSvg
                    steps={waterfallSteps}
                    valueFormatter={money}
                  />
                ) : (
                  <p className="text-xs text-muted-foreground py-8 text-center">
                    No P&amp;L bridge records available.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Organization Revenue &amp; Volume Contribution ({timeframe})
              </CardTitle>
              <CardDescription>
                Realized store transactions + active Anime MRR for selected
                timeframe
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Business Unit</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Catalog Items</th>
                      <th className="py-2 pr-3">Realized Items</th>
                      <th className="py-2 pr-3">Cancelled</th>
                      <th className="py-2 pr-3">Units Sold</th>
                      <th className="py-2 text-right">Realized Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unitSummaries.map((u) => (
                      <tr key={u.org.id} className="border-b last:border-0">
                        <td className="py-2.5 pr-3 font-mono font-semibold">
                          {u.org.code}
                        </td>
                        <td className="py-2.5 pr-3 font-medium">
                          {u.org.name}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant="outline" className="text-[10px]">
                            {u.org.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3">
                          {u.catalogCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3">
                          {u.orderCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-amber-600 dark:text-amber-400">
                          {u.cancelledCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3">
                          {u.unitsSold.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right font-semibold">
                          {money(u.realizedUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "monthly" && (
        <Card>
          <CardHeader className="space-y-2.5">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                Monthly Wait-Time, Cancellation &amp; Net Profit Ledger
              </CardTitle>
              <CardDescription>
                Full historical month-by-month audit from operational warehouse
                facts
              </CardDescription>
            </div>
            {(() => {
              const badMonths = (intel?.monthlyOps ?? []).filter(
                (m) => m.statusFlag === "danger",
              );
              return (
                <AnalyticsVerdict
                  level={badMonths.length > 0 ? "bad" : "good"}
                  headline={
                    badMonths.length > 0
                      ? `${badMonths.length} problem month(s) flagged in warehouse ledger (${badMonths.slice(-3).map((m) => m.month).join(", ")})`
                      : "All recorded months maintained healthy fulfillment and positive profit"
                  }
                  detail="Rows marked RED/FLAG experienced net profit loss or cancel+return rates above 15%."
                />
              );
            })()}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">Orders</th>
                    <th className="py-2 pr-3">Avg Delivery Wait</th>
                    <th className="py-2 pr-3">Avg PO Lead</th>
                    <th className="py-2 pr-3">Cancel + Return %</th>
                    <th className="py-2 pr-3">Fulfilled %</th>
                    <th className="py-2 pr-3">OpEx &amp; Returns</th>
                    <th className="py-2 pr-3 text-right">Net Profit</th>
                    <th className="py-2 text-right">Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(intel?.monthlyOps ?? [])].reverse().map((m) => (
                    <tr key={m.month} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono font-medium">
                        {m.month}
                      </td>
                      <td className="py-2 pr-3">{m.orders.toLocaleString()}</td>
                      <td className="py-2 pr-3 font-mono">
                        {m.avgWaitDays !== null && m.avgWaitDays > 0
                          ? `${m.avgWaitDays.toFixed(1)}d`
                          : "—"}
                      </td>
                      <td className="py-2 pr-3 font-mono">
                        {m.avgLeadDays !== null && m.avgLeadDays > 0
                          ? `${m.avgLeadDays.toFixed(1)}d`
                          : "—"}
                      </td>
                      <td className="py-2 pr-3 font-mono">
                        {m.cancelReturnPct.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-3 font-mono">
                        {m.fulfilledPct.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-3">
                        {money(m.opExAndReturnsUsd)}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right font-semibold ${
                          m.netProfitUsd < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {money(m.netProfitUsd)}
                      </td>
                      <td className="py-2 text-right">
                        <Badge
                          variant={
                            m.statusFlag === "danger"
                              ? "destructive"
                              : m.statusFlag === "warn"
                                ? "secondary"
                                : "outline"
                          }
                          className="text-[10px] uppercase"
                        >
                          {m.statusFlag}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "units" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Building2 className="h-4 w-4 text-indigo-500" />
                Manga Operating Expenses by Category
              </CardTitle>
              <CardDescription>
                Actual expense rows tracked in Manga &amp; Light Novel (`operating_expenses`)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {(audience?.opExBreakdown ?? []).map((row) => (
                <div
                  key={row.category}
                  className="flex items-center justify-between border-b last:border-0 pb-2"
                >
                  <span className="font-medium">{row.category}</span>
                  <span className="font-mono font-semibold">
                    {money(row.amountUsd)}
                  </span>
                </div>
              ))}
              {(!audience?.opExBreakdown ||
                audience.opExBreakdown.length === 0) && (
                <p className="text-muted-foreground">
                  No operating expense rows loaded yet.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                Merchandise Supply Chain &amp; SLA Report
              </CardTitle>
              <CardDescription>
                Variant coverage, supplier concentration, and fulfillment lead times
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {supply ? (
                <>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">
                      Varianted Catalog Coverage
                    </span>
                    <span className="font-semibold">
                      {supply.trackedVariantProducts.toLocaleString()} /{" "}
                      {supply.totalMerchProducts.toLocaleString()} products
                    </span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">
                      Active PO Suppliers / Registered
                    </span>
                    <span className="font-semibold">
                      {supply.activePoSuppliers} /{" "}
                      {supply.totalRegisteredSuppliers} ({supply.totalPos} POs)
                    </span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-muted-foreground">
                      Supplier PO Lead Time &amp; On-Time SLA
                    </span>
                    <span className="font-semibold">
                      {(supply.avgSupplierLeadDays ?? 0).toFixed(1)}d ({supply.onTimePoPct}%
                      on-time)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Customer Delivery Wait (Order to Delivered)
                    </span>
                    <span className="font-semibold">
                      {(supply.avgDeliveryWaitDays ?? 0).toFixed(1)}d (Transit{" "}
                      {(supply.avgTransitDays ?? 0).toFixed(1)}d)
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">
                  Supply chain telemetry unavailable.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
