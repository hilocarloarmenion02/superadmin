"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import {
  DonutPieChartSvg,
  ForecastLineChartSvg,
  TrajectoryLineChartSvg,
  WaterfallBridgeSvg,
} from "@/components/loxada/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { computeSalesForecast } from "@/lib/dw/mining";
import {
  filterTransactionsByTimeframe,
  isRealizedTransaction,
  TimeframeKey,
} from "@/lib/dw/olap";
import { PrescriptiveDecision } from "@/lib/types";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  DollarSign,
  FileText,
  History,
  Layers,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

const TIMEFRAMES: { key: TimeframeKey; label: string }[] = [
  { key: "all", label: "All Time" },
  { key: "ytd", label: "2026 YTD" },
  { key: "90d", label: "Last 90 Days" },
  { key: "30d", label: "Last 30 Days" },
];

export default function DashboardOverviewPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");
  const [trajectoryTab, setTrajectoryTab] = useState<"revenue" | "fulfillment">(
    "revenue",
  );
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState<string | null>(null);

  const intel = snapshot.intelligence;
  const wf = intel?.waterfall;
  const supply = intel?.supplyHealth;
  const audience = intel?.audienceHealth;

  const scopedTxs = useMemo(
    () => filterTransactionsByTimeframe(snapshot.transactions, timeframe),
    [snapshot.transactions, timeframe],
  );

  const realizedScopedTxs = useMemo(
    () => scopedTxs.filter((t) => isRealizedTransaction(t)),
    [scopedTxs],
  );

  // Scoped revenue by org & timeframe so timeframe pills interactively update executive totals & donut shares
  const scopedRevenueByOrg = useMemo(() => {
    const manga = realizedScopedTxs
      .filter((t) => t.orgSlug === "manga")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const merch = realizedScopedTxs
      .filter((t) => t.orgSlug === "merchandise")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const animeMrr = snapshot.subscriptionFacts
      .filter((f) => f.activeCount > 0)
      .reduce((s, f) => s + f.mrrUsd, 0);
    const total = manga + merch + animeMrr;
    return { manga, merch, animeMrr, total };
  }, [realizedScopedTxs, snapshot.subscriptionFacts]);

  const forecastPoints = useMemo(
    () =>
      computeSalesForecast(snapshot.transactions, snapshot.subscriptionFacts),
    [snapshot.transactions, snapshot.subscriptionFacts],
  );

  // Scoped Top Franchises Donut slices (all-time uses intelligence.topFranchisesPie; filtered recomputes on the fly)
  const franchiseSlices = useMemo(() => {
    if (timeframe === "all" && intel?.topFranchisesPie?.length) {
      return intel.topFranchisesPie.map((f) => ({
        label: f.label,
        value: f.valueUsd,
        sharePct: f.sharePct,
      }));
    }
    const bySeries = new Map<string, number>();
    for (const tx of realizedScopedTxs) {
      if (tx.orgSlug === "anime") continue;
      const key = tx.titleName || "Original IP";
      bySeries.set(key, (bySeries.get(key) ?? 0) + tx.totalAmountUsd);
    }
    const entries = Array.from(bySeries.entries()).sort((a, b) => b[1] - a[1]);
    const grand = entries.reduce((s, [, v]) => s + v, 0);
    if (grand <= 0) return [];
    const top4 = entries.slice(0, 4);
    const rest = entries.slice(4).reduce((s, [, v]) => s + v, 0);
    const rows = top4.map(([label, value]) => ({
      label,
      value,
      sharePct: Number(((value / grand) * 100).toFixed(1)),
    }));
    if (rest > 0) {
      rows.push({
        label: "Other Franchises",
        value: rest,
        sharePct: Number(((rest / grand) * 100).toFixed(1)),
      });
    }
    return rows;
  }, [timeframe, intel, realizedScopedTxs]);

  // Strict physical-only low stock queue (excludes Anime & Digital editions so 0-stock digital SKUs never trigger false alarms)
  const physicalAlerts = useMemo(() => {
    const productAlerts = snapshot.products
      .filter((p) => {
        if (p.orgSlug === "anime") return false;
        const fmt = (p.formatOrSize || "").toLowerCase();
        if (fmt.includes("digital")) return false;
        return p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold;
      })
      .map((p) => ({
        id: p.id,
        name: p.name,
        orgName: p.orgName,
        stock: p.stockQty,
        detail: `${p.formatOrSize || "Physical"} (threshold ${p.reorderThreshold})`,
      }));

    const variantAlerts = snapshot.variants
      .filter((v) => v.orgSlug !== "anime" && v.stock <= v.reorderThreshold)
      .map((v) => ({
        id: `var-${v.id}`,
        name: v.productName,
        orgName: v.orgSlug === "merchandise" ? "Merchandise" : "Manga Print",
        stock: v.stock,
        detail: `Size/Edition ${v.sizeOrFormat} (threshold ${v.reorderThreshold})`,
      }));

    return [...variantAlerts, ...productAlerts]
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 8);
  }, [snapshot.products, snapshot.variants]);

  // Waterfall steps built cleanly from live computed Gross-to-Net profit bridge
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

  // Monthly Fulfillment Trajectory (%) for switcher chart
  const fulfillmentPoints = useMemo(() => {
    if (!intel?.monthlyOps?.length) return [];
    return intel.monthlyOps.slice(-12).map((m) => ({
      label: m.month,
      value: m.fulfilledPct,
    }));
  }, [intel]);

  const recentMonthlyOps = useMemo(() => {
    if (!intel?.monthlyOps?.length) return [];
    return [...intel.monthlyOps].slice(-12).reverse();
  }, [intel]);

  const handleDecision = async (
    d: PrescriptiveDecision,
    status: "approved" | "dismissed",
  ) => {
    setDecidingId(d.id);
    setDecisionNote(null);
    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: d.id,
          title: d.title,
          category: d.category,
          targetOrgSlug: d.targetOrgSlug,
          recommendationText: d.recommendationText,
          supportingMetrics: d.supportingMetrics,
          status,
        }),
      });
      if (res.ok) {
        setDecisionNote(
          `${status === "approved" ? "Approved" : "Dismissed"}: ${d.title}`,
        );
        router.refresh();
      } else {
        const err = await res.json().catch(() => ({}));
        setDecisionNote(err.error || "Unable to save decision status.");
      }
    } finally {
      setDecidingId(null);
    }
  };

  const pendingDecisions = snapshot.decisions.filter(
    (d) => d.status === "pending",
  );
  const topDecisions = [
    ...pendingDecisions,
    ...snapshot.decisions.filter((d) => d.status !== "pending"),
  ].slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header & Executive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              Company Overview
            </h1>
            <Badge
              variant="outline"
              className="text-[11px] font-medium gap-1.5"
            >
              <Database className="h-3 w-3 text-indigo-500" />
              {intel?.dataMode === "warehouse" ? "DW Archive" : "Live Sync"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Whole-LOXADA profit bridge, delivery speed, concentration risks, and
            actionable owner moves across Manga, Anime, and Merchandise.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1 text-xs">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.key}
                type="button"
                onClick={() => setTimeframe(tf.key)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  timeframe === tf.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
          <Link href="/olap">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <BarChart3 className="h-3.5 w-3.5" />
              Sales Breakdown
            </Button>
          </Link>
          <Link href="/reports">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <FileText className="h-3.5 w-3.5" />
              View Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Row 1: 4 Contextual BANs (Every metric paired with margin, denominator, or risk) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* BAN 1: Profit & Margin */}
        <Card className="border-emerald-500/25 bg-emerald-500/[0.03]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-foreground/80">
                {timeframe === "all"
                  ? "Realized Net Profit"
                  : `Realized Sales (${TIMEFRAMES.find((t) => t.key === timeframe)?.label})`}
              </CardDescription>
              <DollarSign className="h-4 w-4 text-emerald-500" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight">
                {timeframe === "all" && wf
                  ? money(wf.netProfitUsd)
                  : money(scopedRevenueByOrg.total)}
              </span>
              {wf && (
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px]"
                >
                  {wf.netMarginPct.toFixed(1)}% Net Margin
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {wf
                ? `Gross ${money(wf.grossRealizedUsd)} • COGS ${money(wf.cogsUsd)} • OpEx ${money(wf.opExUsd)}`
                : "Gross sales across active business units"}
            </p>
          </CardContent>
        </Card>

        {/* BAN 2: Fulfillment Wait Time & Leakage */}
        <Card className="border-amber-500/25 bg-amber-500/[0.03]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-foreground/80">
                Order Wait Time &amp; Leakage
              </CardDescription>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight">
                {supply && supply.avgDeliveryWaitDays !== null
                  ? `${supply.avgDeliveryWaitDays.toFixed(1)}d avg delivery`
                  : "—"}
              </span>
              {wf && (
                <Badge variant="outline" className="text-[11px]">
                  {supply && supply.avgSupplierLeadDays !== null
                    ? `${supply.avgSupplierLeadDays.toFixed(1)}d PO lead`
                    : "PO lead —"}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {wf
                ? `${wf.cancelledCount.toLocaleString()} cancelled (${money(wf.cancelledLostUsd)}) • ${wf.returnsCount.toLocaleString()} returns (${money(wf.returnsRefundsUsd)})`
                : "Delivery speed and lost order leakage"}
            </p>
          </CardContent>
        </Card>

        {/* BAN 3: Catalog & Supplier Concentration */}
        <Card className="border-indigo-500/25 bg-indigo-500/[0.03]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-foreground/80">
                Catalog Risk &amp; Suppliers
              </CardDescription>
              <Layers className="h-4 w-4 text-indigo-500" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight">
                {supply
                  ? `${supply.activePoSuppliers}/${supply.totalRegisteredSuppliers} active PO suppliers`
                  : `${physicalAlerts.length} physical alerts`}
              </span>
              {supply && (
                <Badge variant="outline" className="text-[11px]">
                  {supply.onTimePoPct}% on-time ({supply.totalPos} POs)
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {supply
                ? `${supply.trackedVariantProducts.toLocaleString()}/${supply.totalMerchProducts.toLocaleString()} Merch varianted • ${supply.zeroStockVariants} zero-stock sizes`
                : `${physicalAlerts.length} physical stock alerts`}
            </p>
          </CardContent>
        </Card>

        {/* BAN 4: Cross-Org Audience & Anime Paid Mix */}
        <Card className="border-sky-500/25 bg-sky-500/[0.03]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-foreground/80">
                Cross-Org Buyers &amp; Paid Mix
              </CardDescription>
              <Users className="h-4 w-4 text-sky-500" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight">
                {audience
                  ? `${audience.crossOrgOverlapCount.toLocaleString()} cross-org buyers`
                  : "—"}
              </span>
              {audience && (
                <Badge variant="outline" className="text-[11px]">
                  {audience.animePaidSubs}/{audience.animeTotalSubs} Anime paid
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {audience
                ? `${audience.totalPayingBuyers.toLocaleString()} store buyers • Manga ${money(audience.mangaPrintRevUsd)} print / ${money(audience.mangaDigitalRevUsd)} digital`
                : "Cross-brand customer overlap & paid mix"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Visual Trio — Highest-Selling Franchises Pie, Profit Waterfall, Trajectory + Forecast */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card A: Pie / Donut Chart */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Highest-Selling Franchises
                </CardTitle>
                <CardDescription>
                  Revenue concentration across IP ({TIMEFRAMES.find((t) => t.key === timeframe)?.label})
                </CardDescription>
              </div>
              <Link href="/olap">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  Slice <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <DonutPieChartSvg
              slices={franchiseSlices}
              centerLabel="Store Revenue"
              centerValue={money(
                franchiseSlices.reduce((s, f) => s + f.value, 0),
              )}
              valueFormatter={money}
            />
          </CardContent>
        </Card>

        {/* Card B: Gross-to-Net Waterfall */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Gross-to-Net Profit Waterfall
            </CardTitle>
            <CardDescription>
              All-time realized sales minus COGS, Manga OpEx, and returns
            </CardDescription>
          </CardHeader>
          <CardContent>
            {waterfallSteps.length > 0 ? (
              <WaterfallBridgeSvg
                steps={waterfallSteps}
                valueFormatter={money}
              />
            ) : (
              <div className="text-xs text-muted-foreground py-8 text-center">
                No profit bridge records yet.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card C: Combined Revenue Trajectory + 3M Forecast OR Monthly Fulfillment Trajectory */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  {trajectoryTab === "revenue"
                    ? "Revenue + 3-Month Outlook"
                    : "Order Fulfillment Rate %"}
                </CardTitle>
                <CardDescription>
                  {trajectoryTab === "revenue"
                    ? "Historical actuals paired with OLS 3-month projection"
                    : "Monthly fulfilled order share vs cancellations & returns"}
                </CardDescription>
              </div>
              <div className="inline-flex rounded-md border p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTrajectoryTab("revenue")}
                  className={`rounded px-2 py-0.5 font-medium ${
                    trajectoryTab === "revenue"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  Revenue
                </button>
                <button
                  type="button"
                  onClick={() => setTrajectoryTab("fulfillment")}
                  className={`rounded px-2 py-0.5 font-medium ${
                    trajectoryTab === "fulfillment"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  Fulfillment
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {trajectoryTab === "revenue" ? (
              <ForecastLineChartSvg
                points={forecastPoints}
                valueFormatter={money}
              />
            ) : (
              <TrajectoryLineChartSvg
                points={fulfillmentPoints}
                unitSuffix="%"
                strokeClass="stroke-emerald-500"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Monthly Wait-Time & Exception Table + Cross-Company Franchise Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Monthly Wait Time, Return % &amp; Net Profit
                </CardTitle>
                <CardDescription>
                  Trailing 12 active months — red flags highlight return spikes
                  or margin dips
                </CardDescription>
              </div>
              <Link href="/reports">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  Export Table <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">Orders</th>
                    <th className="py-2 pr-3">Avg Wait</th>
                    <th className="py-2 pr-3">PO Lead</th>
                    <th className="py-2 pr-3">Cancel/Ret %</th>
                    <th className="py-2 pr-3">OpEx &amp; Ret</th>
                    <th className="py-2 pr-3 text-right">Net Profit</th>
                    <th className="py-2 text-right">Health</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMonthlyOps.map((m) => (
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
                        <span
                          className={
                            m.cancelReturnPct >= 15
                              ? "text-rose-600 dark:text-rose-400 font-semibold"
                              : m.cancelReturnPct >= 8
                                ? "text-amber-600 dark:text-amber-400"
                                : ""
                          }
                        >
                          {m.cancelReturnPct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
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
                          {m.statusFlag === "danger"
                            ? "Flag"
                            : m.statusFlag === "warn"
                              ? "Watch"
                              : "OK"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {recentMonthlyOps.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-6 text-center text-muted-foreground"
                      >
                        No monthly operations telemetry yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Cross-Company Franchise Coverage Matrix */}
        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Cross-Company Franchise Matrix
                </CardTitle>
                <CardDescription>
                  Spots Manga hits missing Merch tie-ins or Anime adaptations
                </CardDescription>
              </div>
              <Link href="/insights">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  Insights <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {(intel?.franchiseCoverage ?? []).slice(0, 6).map((row) => (
              <div
                key={row.franchise}
                className="rounded-lg border p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm truncate">
                    {row.franchise}
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {money(row.merchRevenueUsd)} Merch
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                  <span>Manga Follows: {row.mangaFollows.toLocaleString()}</span>
                  <span>
                    Anime:{" "}
                    {row.animeEpisodes > 0
                      ? `${row.animeEpisodes} eps (${row.animeRating.toFixed(1)}/10)`
                      : "No episodes"}
                  </span>
                </div>
                <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded px-2 py-1">
                  {row.gapNote}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Compact Single Business Units Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {snapshot.organizations.map((org) => {
          const catalogCount = snapshot.products.filter(
            (p) => p.orgSlug === org.slug,
          ).length;
          const unitRev =
            org.slug === "anime"
              ? scopedRevenueByOrg.animeMrr
              : org.slug === "manga"
                ? scopedRevenueByOrg.manga
                : scopedRevenueByOrg.merch;
          return (
            <Link key={org.id} href={`/orgs/${org.slug}`}>
              <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
                <CardContent className="pt-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {org.code}
                      </Badge>
                      <span
                        className={`text-[10px] font-medium ${
                          org.status === "active"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        {org.status === "active" ? "Connected" : "Inactive"}
                      </span>
                    </div>
                    <p className="font-semibold text-sm mt-1 truncate">
                      {org.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {catalogCount.toLocaleString()} catalog items
                      {org.slug === "anime" && audience
                        ? ` • ${audience.animePaidSubs} paid subs`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-base font-bold">{money(unitRev)}</div>
                    <span className="text-[11px] text-primary inline-flex items-center gap-0.5">
                      Open unit <ArrowUpRight className="h-3 w-3" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Row 4: Prescriptive Owner Moves + Sync Digest & Physical Stock Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Prescriptive Actions */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Best Owner Moves
                </CardTitle>
                <CardDescription>
                  Ranked from Descriptive + Diagnostic + Predictive signals
                </CardDescription>
              </div>
              <Link href="/insights">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  All Moves ({snapshot.decisions.length}){" "}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {decisionNote && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {decisionNote}
              </div>
            )}
            {topDecisions.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border p-3.5 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {d.category}
                      </Badge>
                      <Badge
                        variant={
                          d.status === "approved"
                            ? "secondary"
                            : d.status === "dismissed"
                              ? "outline"
                              : "default"
                        }
                        className="text-[10px] uppercase"
                      >
                        {d.status}
                      </Badge>
                    </div>
                    <p className="font-semibold text-sm text-foreground pt-1">
                      {d.title}
                    </p>
                  </div>
                  {d.status === "pending" && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="default"
                        className="h-7 text-xs gap-1"
                        disabled={decidingId === d.id}
                        onClick={() => handleDecision(d, "approved")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs gap-1"
                        disabled={decidingId === d.id}
                        onClick={() => handleDecision(d, "dismissed")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {d.recommendationText}
                </p>
                {Object.keys(d.supportingMetrics || {}).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {Object.entries(d.supportingMetrics).map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded bg-muted px-2 py-0.5 font-mono text-[11px]"
                      >
                        {k}: {String(v)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Sync Digest + Physical-Only Low Stock */}
        <div className="lg:col-span-5 space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4 text-indigo-500" />
                    What Changed Since Last Sync
                  </CardTitle>
                  <CardDescription>
                    Bronze mirror &amp; row-version archive digest
                  </CardDescription>
                </div>
                <Link href="/warehouse">
                  <Button variant="ghost" size="sm" className="h-7 text-xs">
                    Mirror Explorer
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Archived Versions</div>
                  <div className="text-lg font-bold mt-0.5">
                    {(intel?.syncDigest.archivedVersionsTotal ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Latest Sync</div>
                  <div className="text-sm font-semibold mt-1 truncate">
                    {intel?.syncDigest.latestRunAt
                      ? new Date(intel.syncDigest.latestRunAt).toLocaleString()
                      : "Pending run"}
                  </div>
                </div>
              </div>
              {intel?.syncDigest.recentChanges?.length ? (
                <div className="space-y-1.5">
                  {intel.syncDigest.recentChanges.slice(0, 5).map((rc) => (
                    <div
                      key={rc.table}
                      className="flex items-center justify-between border-b last:border-0 pb-1.5"
                    >
                      <span className="font-mono text-[11px]">{rc.table}</span>
                      <Badge variant="outline" className="text-[10px]">
                        +{rc.count.toLocaleString()} snapshot(s)
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Run a Warehouse Sync to record Bronze row-level diffs across
                  all 63 source tables.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                    Physical Low-Stock Watchlist
                  </CardTitle>
                  <CardDescription>
                    Strictly physical inventory (digital/Anime excluded)
                  </CardDescription>
                </div>
                <Link href="/inventory">
                  <Button variant="ghost" size="sm" className="h-7 text-xs">
                    Inventory
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {physicalAlerts.length > 0 ? (
                physicalAlerts.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 border-b last:border-0 pb-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {item.orgName} • {item.detail}
                      </p>
                    </div>
                    <Badge
                      variant={item.stock === 0 ? "destructive" : "secondary"}
                      className="shrink-0 font-mono"
                    >
                      {item.stock} left
                    </Badge>
                  </div>
                ))
              ) : (
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 py-2">
                  <TrendingUp className="h-4 w-4" />
                  <span>
                    All tracked physical SKUs and variants are above threshold.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
