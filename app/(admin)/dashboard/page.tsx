"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import {
  DonutPieChartSvg,
  ForecastLineChartSvg,
  TrajectoryLineChartSvg,
  WaterfallBridgeSvg,
} from "@/components/loxada/charts";
import { AnalyticsVerdict, VerdictLevel } from "@/components/loxada/verdict-banner";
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
  getTimeframeBounds,
  isRealizedTransaction,
  TimeframeKey,
} from "@/lib/dw/olap";
import { PrescriptiveDecision } from "@/lib/types";
import {
  ArrowUpRight,
  BarChart3,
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

  // Scoped P&L metrics matched to active timeframe
  const scopedFinancials = useMemo(() => {
    if (timeframe === "all" && wf) {
      return {
        grossUsd: wf.grossRealizedUsd,
        cogsUsd: wf.cogsUsd,
        opExUsd: wf.opExUsd,
        returnsUsd: wf.returnsRefundsUsd,
        netProfitUsd: wf.netProfitUsd,
        netMarginPct: wf.netMarginPct,
      };
    }

    const nowMs = Date.now();
    const bounds = getTimeframeBounds(timeframe, nowMs);
    const inBounds = (iso: string) => {
      const ms = new Date(iso).getTime();
      if (!Number.isFinite(ms) || ms > nowMs) return false;
      return !bounds || ms >= bounds.startMs;
    };

    const storeGross = realizedScopedTxs
      .filter((t) => t.orgSlug !== "anime")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const animePayGross = realizedScopedTxs
      .filter((t) => t.orgSlug === "anime")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const grossUsd = storeGross + animePayGross;

    const cogsUsd = realizedScopedTxs
      .filter((t) => t.orgSlug !== "anime")
      .reduce((s, t) => s + (t.unitCostUsd ?? 0) * t.quantity, 0);

    const opExUsd = (snapshot.ops?.operatingExpenses ?? [])
      .filter((e) => inBounds(e.expenseDate))
      .reduce((s, e) => s + e.amountUsd, 0);

    const returnsUsd = (snapshot.ops?.returnsRefunds ?? [])
      .filter((r) => r.status !== "rejected" && inBounds(r.createdAt))
      .reduce((s, r) => s + r.refundAmountUsd, 0);

    const netProfitUsd = Number(
      (grossUsd - cogsUsd - opExUsd - returnsUsd).toFixed(2),
    );
    const netMarginPct =
      grossUsd > 0 ? Number(((netProfitUsd / grossUsd) * 100).toFixed(1)) : 0;

    return {
      grossUsd,
      cogsUsd,
      opExUsd,
      returnsUsd,
      netProfitUsd,
      netMarginPct,
    };
  }, [timeframe, wf, realizedScopedTxs, snapshot.ops]);

  const forecastPoints = useMemo(
    () =>
      computeSalesForecast(snapshot.transactions, snapshot.subscriptionFacts),
    [snapshot.transactions, snapshot.subscriptionFacts],
  );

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
        label: "Other Titles",
        value: rest,
        sharePct: Number(((rest / grand) * 100).toFixed(1)),
      });
    }
    return rows;
  }, [timeframe, intel, realizedScopedTxs]);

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
        detail: `${p.formatOrSize || "Physical"} (minimum ${p.reorderThreshold})`,
      }));

    const variantAlerts = snapshot.variants
      .filter((v) => v.orgSlug !== "anime" && v.stock <= v.reorderThreshold)
      .map((v) => ({
        id: `var-${v.id}`,
        name: v.productName,
        orgName: v.orgSlug === "merchandise" ? "Merchandise" : "Manga Print",
        stock: v.stock,
        detail: `Size ${v.sizeOrFormat} (minimum ${v.reorderThreshold})`,
      }));

    return [...variantAlerts, ...productAlerts]
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 8);
  }, [snapshot.products, snapshot.variants]);

  const waterfallSteps = useMemo(() => {
    if (!wf) return [];
    return [
      {
        label: "Total Collected",
        amount: wf.grossRealizedUsd,
        kind: "start" as const,
      },
      { label: "- Item Cost", amount: -wf.cogsUsd, kind: "minus" as const },
      { label: "- Expenses", amount: -wf.opExUsd, kind: "minus" as const },
      {
        label: "- Returns",
        amount: -wf.returnsRefundsUsd,
        kind: "minus" as const,
      },
      {
        label: "Profit Kept",
        amount: wf.netProfitUsd,
        kind: "end" as const,
      },
    ];
  }, [wf]);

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

  // Dynamic Verdict Summaries so every block states Good / Attention / Risk in 1 glance
  const topFranchise = franchiseSlices[0];
  const franchiseVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !topFranchise
    ? {
        level: "watch",
        headline: "No store sales in this window",
        detail: "Select a wider timeframe to inspect title concentration.",
      }
    : topFranchise.sharePct >= 60
      ? {
          level: "bad",
          headline: `Too dependent on ${topFranchise.label} (${topFranchise.sharePct}%)`,
          detail: `One title brings ${topFranchise.sharePct}% of all revenue. If fans lose interest in this title, overall company income drops sharply.`,
        }
      : topFranchise.sharePct >= 40
        ? {
            level: "watch",
            headline: `Top title leads at ${topFranchise.sharePct}%`,
            detail: `${topFranchise.label} drives nearly half of store sales — keep growing runner-up titles.`,
          }
        : {
            level: "good",
            headline: "Well-diversified sales across titles",
            detail: `No single series dominates revenue (top share is ${topFranchise.sharePct}%).`,
          };

  const profitVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !wf
    ? {
        level: "watch",
        headline: "Profit breakdown loading",
        detail: "Waiting for order and expense records.",
      }
    : wf.netMarginPct >= 20
      ? {
          level: "good",
          headline: `Healthy profit margin (${wf.netMarginPct.toFixed(1)}% kept)`,
          detail: `Out of ${money(wf.grossRealizedUsd)} collected, we kept ${money(wf.netProfitUsd)} after paying item costs, operating expenses, and returns.`,
        }
      : wf.netMarginPct > 0
        ? {
            level: "watch",
            headline: `Thin profit margin (${wf.netMarginPct.toFixed(1)}% kept)`,
            detail: "Item costs and expenses are taking up most of store revenue.",
          }
        : {
            level: "bad",
            headline: "Losing money overall",
            detail: `Costs and returns exceed total sales by ${money(Math.abs(wf.netProfitUsd))}.`,
          };

  const forecastVerdict = useMemo((): {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } => {
    const actuals = forecastPoints.filter((p) => p.actualUsd !== null);
    const projs = forecastPoints.filter((p) => p.actualUsd === null);
    if (actuals.length < 2 || projs.length === 0) {
      return {
        level: "watch",
        headline: "Not enough monthly history yet",
        detail: "Need at least 2 months of sales to project next quarter.",
      };
    }
    const latestActual = actuals[actuals.length - 1].actualUsd ?? 0;
    const endProj = projs[projs.length - 1].projectedUsd;
    const diffPct =
      latestActual > 0 ? ((endProj - latestActual) / latestActual) * 100 : 0;
    if (diffPct >= 5) {
      return {
        level: "good",
        headline: `Sales projected to grow (+${diffPct.toFixed(1)}%)`,
        detail: `Next 3 months trend toward ${money(endProj)}/month vs. ${money(latestActual)} in the latest completed month.`,
      };
    }
    if (diffPct <= -5) {
      return {
        level: "bad",
        headline: `Sales projected to slow (${diffPct.toFixed(1)}%)`,
        detail: `Recent trend points down toward ${money(endProj)}/month unless promotions or new releases boost demand.`,
      };
    }
    return {
      level: "good",
      headline: "Sales holding steady over the next 3 months",
      detail: `Monthly revenue is tracking around ${money(endProj)}/month (${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(1)}% vs. recent month).`,
    };
  }, [forecastPoints, money]);

  const badMonths = recentMonthlyOps.filter((m) => m.statusFlag === "danger");
  const watchMonths = recentMonthlyOps.filter((m) => m.statusFlag === "warn");
  const monthlyVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } =
    badMonths.length > 0
      ? {
          level: "bad",
          headline: `${badMonths.length} problem month(s) flagged: ${badMonths.map((m) => m.month).join(", ")}`,
          detail: `${badMonths[0].month} saw ${badMonths[0].cancelReturnPct.toFixed(1)}% cancelled/returned orders and ${money(badMonths[0].netProfitUsd)} profit — investigate why orders spiked back.`,
        }
      : watchMonths.length > 0
        ? {
            level: "watch",
            headline: `${watchMonths.length} month(s) need attention`,
            detail: "Delivery times or cancellation rates slightly elevated — check amber rows below.",
          }
        : {
            level: "good",
            headline: "All 12 recent months are healthy",
            detail: "Positive monthly profit with steady delivery speed and low cancellations.",
          };

  const handleDismiss = async (d: PrescriptiveDecision) => {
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
          status: "dismissed",
        }),
      });
      if (res.ok) {
        setDecisionNote(`Hid suggestion: ${d.title}`);
        router.refresh();
      }
    } finally {
      setDecidingId(null);
    }
  };

  const activeSuggestions = snapshot.decisions.filter(
    (d) => d.status !== "dismissed",
  );
  const shownSuggestions = (
    activeSuggestions.length > 0 ? activeSuggestions : snapshot.decisions
  ).slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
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
              {intel?.dataMode === "warehouse" ? "Saved Warehouse" : "Live Store Data"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            At-a-glance health check across Manga, Anime, and Merchandise — every chart tells you what it checks and whether performance is healthy or needs attention.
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

      {/* Row 1: 4 Question-Driven KPI Cards with Good/Watch/Bad Verdicts */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1 */}
        <Card className="border-emerald-500/25 bg-emerald-500/[0.03]">
          <CardHeader className="pb-1.5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                Are We Making Money?
              </CardTitle>
              <DollarSign className="h-4 w-4 text-emerald-500 shrink-0" />
            </div>
            <CardDescription className="text-[11px]">
              Total collected &amp; profit kept ({TIMEFRAMES.find((t) => t.key === timeframe)?.label})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight">
                {money(scopedFinancials.grossUsd)}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                  scopedFinancials.netMarginPct >= 20
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : scopedFinancials.netMarginPct > 0
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                }`}
              >
                {scopedFinancials.netMarginPct.toFixed(1)}% Kept •{" "}
                {scopedFinancials.netMarginPct >= 20
                  ? "Healthy"
                  : scopedFinancials.netMarginPct > 0
                    ? "Thin"
                    : "Loss"}
              </span>
            </div>
            <p
              className="text-xs text-muted-foreground"
              title="Profit Kept = Total Sales minus Item Cost, Operating Expenses (printing, marketing, hosting, shipping, royalties), and Returns"
            >
              Profit kept: <strong>{money(scopedFinancials.netProfitUsd)}</strong>{" "}
              (after {money(scopedFinancials.cogsUsd)} item cost &amp;{" "}
              {money(scopedFinancials.opExUsd)} expenses)
            </p>
          </CardContent>
        </Card>

        {/* KPI 2 */}
        <Card className="border-amber-500/25 bg-amber-500/[0.03]">
          <CardHeader className="pb-1.5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                How Fast Do Orders Arrive?
              </CardTitle>
              <Clock className="h-4 w-4 text-amber-500 shrink-0" />
            </div>
            <CardDescription className="text-[11px]">
              Customer wait time &amp; cancelled/returned orders
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight">
                {supply && supply.avgDeliveryWaitDays !== null
                  ? `${supply.avgDeliveryWaitDays.toFixed(1)} days`
                  : "—"}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                  (supply?.avgDeliveryWaitDays ?? 0) >= 10
                    ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {(supply?.avgDeliveryWaitDays ?? 0) >= 10 ? "Slow" : "Steady"}
              </span>
            </div>
            <p
              className="text-xs text-muted-foreground"
              title="Restock Time = days from placing a supplier purchase order to receiving goods in the warehouse"
            >
              Supplier restock time:{" "}
              {supply && supply.avgSupplierLeadDays !== null
                ? `${supply.avgSupplierLeadDays.toFixed(1)}d`
                : "—"}{" "}
              •{" "}
              {wf
                ? `${wf.cancelledCount.toLocaleString()} cancelled & ${wf.returnsCount.toLocaleString()} returned`
                : "All orders"}
            </p>
          </CardContent>
        </Card>

        {/* KPI 3 */}
        <Card className="border-rose-500/25 bg-rose-500/[0.03]">
          <CardHeader className="pb-1.5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                Is Supply &amp; Stock Safe?
              </CardTitle>
              <Layers className="h-4 w-4 text-rose-500 shrink-0" />
            </div>
            <CardDescription className="text-[11px]">
              Backup vendor coverage &amp; size-level stock tracking
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold tracking-tight">
                {supply
                  ? `${supply.activePoSuppliers} of ${supply.totalRegisteredSuppliers} Vendors Active`
                  : `${physicalAlerts.length} stock alerts`}
              </span>
              {supply && (
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                    supply.activePoSuppliers <= 1 &&
                    supply.totalRegisteredSuppliers > 1
                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {supply.activePoSuppliers <= 1 &&
                  supply.totalRegisteredSuppliers > 1
                    ? "Single-Vendor Risk"
                    : "Healthy"}
                </span>
              )}
            </div>
            <p
              className="text-xs text-muted-foreground"
              title="Only 50 Merch items track per-size (XS–XL) stock counts. The remaining 1,200 products have no size inventory tracked yet."
            >
              {supply
                ? `Only ${supply.trackedVariantProducts.toLocaleString()} of ${supply.totalMerchProducts.toLocaleString()} Merch items track size counts • ${supply.onTimePoPct}% on-time vendor deliveries`
                : `${physicalAlerts.length} physical items low`}
            </p>
          </CardContent>
        </Card>

        {/* KPI 4 */}
        <Card className="border-sky-500/25 bg-sky-500/[0.03]">
          <CardHeader className="pb-1.5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                Do Fans Shop All 3 Stores?
              </CardTitle>
              <Users className="h-4 w-4 text-sky-500 shrink-0" />
            </div>
            <CardDescription className="text-[11px]">
              Buyers shared across stores &amp; paying Anime members
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold tracking-tight">
                {audience
                  ? `${audience.crossOrgOverlapCount.toLocaleString()} Shared Buyers`
                  : "—"}
              </span>
              {audience && (
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                    audience.crossOrgOverlapCount === 0
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {audience.crossOrgOverlapCount === 0
                    ? "Untapped Growth"
                    : "Growing"}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {audience
                ? `0 of ${audience.totalPayingBuyers.toLocaleString()} buyers shopped both Manga & Merch • ${audience.animePaidSubs} of ${audience.animeTotalSubs} Anime subs pay monthly`
                : "Cross-store buyer overlap"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Visual Trio — Every chart states WHY it's here + GOOD/BAD Verdict */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="pb-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Are We Too Dependent on One Title?
                </CardTitle>
                <CardDescription>
                  Share of store revenue by series ({TIMEFRAMES.find((t) => t.key === timeframe)?.label})
                </CardDescription>
              </div>
              <Link href="/olap">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  Explore <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
            <AnalyticsVerdict {...franchiseVerdict} />
          </CardHeader>
          <CardContent>
            <DonutPieChartSvg
              slices={franchiseSlices}
              centerLabel="Store Sales"
              centerValue={money(
                franchiseSlices.reduce((s, f) => s + f.value, 0),
              )}
              valueFormatter={money}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 space-y-2.5">
            <div>
              <CardTitle className="text-base">
                Where Did Every Peso Go?
              </CardTitle>
              <CardDescription>
                All-time sales minus item cost, business expenses &amp; returns
              </CardDescription>
            </div>
            <AnalyticsVerdict {...profitVerdict} />
          </CardHeader>
          <CardContent>
            {waterfallSteps.length > 0 ? (
              <WaterfallBridgeSvg
                steps={waterfallSteps}
                valueFormatter={money}
              />
            ) : (
              <div className="text-xs text-muted-foreground py-8 text-center">
                No sales and cost records yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  {trajectoryTab === "revenue"
                    ? "Are Sales Growing or Shrinking?"
                    : "Do Orders Complete Cleanly?"}
                </CardTitle>
                <CardDescription>
                  {trajectoryTab === "revenue"
                    ? "Past monthly sales + 3-month trend estimate"
                    : "Share of orders fulfilled without cancelling or returning"}
                </CardDescription>
              </div>
              <div className="inline-flex rounded-md border p-0.5 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => setTrajectoryTab("revenue")}
                  className={`rounded px-2 py-0.5 font-medium ${
                    trajectoryTab === "revenue"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  Sales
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
                  Success %
                </button>
              </div>
            </div>
            <AnalyticsVerdict {...forecastVerdict} />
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

      {/* Row 3: Monthly Health Check Table + Cross-Brand Missed Revenue Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7">
          <CardHeader className="pb-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Which Months Had Delays, Returns, or Losses?
                </CardTitle>
                <CardDescription>
                  Monthly performance ledger checking delivery speed, returns, and net profit
                </CardDescription>
              </div>
              <Link href="/reports">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  Export Table <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
            <AnalyticsVerdict {...monthlyVerdict} />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">Orders</th>
                    <th className="py-2 pr-3">Delivery Time</th>
                    <th className="py-2 pr-3">Restock Time</th>
                    <th className="py-2 pr-3">Cancel + Return</th>
                    <th className="py-2 pr-3">Expenses &amp; Returns</th>
                    <th className="py-2 pr-3 text-right">Profit Kept</th>
                    <th className="py-2 text-right">Status</th>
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
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase select-none ${
                            m.statusFlag === "danger"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : m.statusFlag === "warn"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {m.statusFlag === "danger"
                            ? "Bad Month"
                            : m.statusFlag === "warn"
                              ? "Watch"
                              : "Healthy"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {recentMonthlyOps.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-6 text-center text-muted-foreground"
                      >
                        No monthly operations history yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Cross-Company Missed Tie-Ins */}
        <Card className="xl:col-span-5">
          <CardHeader className="pb-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Which Hit Titles Lack Merch or Anime?
                </CardTitle>
                <CardDescription>
                  Compares reader popularity in Manga against Anime episodes &amp; Merch sales
                </CardDescription>
              </div>
              <Link href="/insights">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  More Gaps <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
            <AnalyticsVerdict
              level="watch"
              headline="Popular series aren't shared across divisions"
              detail="Top-selling Merch has 0 Anime episodes, while the most-followed Manga hits have 0 Merch or Anime tie-ins."
            />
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
                  <span>Manga Readers: {row.mangaFollows.toLocaleString()}</span>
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

      {/* Compact Business Units Strip */}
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
                      {catalogCount.toLocaleString()} products
                      {org.slug === "anime" && audience
                        ? ` • ${audience.animePaidSubs} paid subscribers`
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

      {/* Row 4: Purely Advisory Owner Suggestions + Sync Archive & Physical Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Suggested Actions for Your Department Teams
                </CardTitle>
                <CardDescription>
                  Read-only strategic advice generated from your sales, costs, and stock data — share with department admins to act on
                </CardDescription>
              </div>
              <Link href="/insights">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  All Suggestions ({snapshot.decisions.length}){" "}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {decisionNote && (
              <div className="rounded-md border bg-muted px-3 py-2 text-xs text-muted-foreground">
                {decisionNote}
              </div>
            )}
            {shownSuggestions.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border p-3.5 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                          d.id === "live-merch-cancellations"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {d.id === "live-merch-cancellations"
                          ? "Urgent Advice"
                          : "Growth Idea"}
                      </span>
                      <span className="text-[11px] text-muted-foreground capitalize">
                        Target: {d.targetOrgSlug} team
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-foreground">
                      {d.title}
                    </p>
                  </div>
                  {d.status !== "dismissed" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs gap-1 text-muted-foreground"
                      disabled={decidingId === d.id}
                      onClick={() => handleDismiss(d)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Hide
                    </Button>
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

        {/* Sync Archive + Physical Stock Watchlist */}
        <div className="lg:col-span-5 space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4 text-indigo-500" />
                    Warehouse Backup &amp; History Log
                  </CardTitle>
                  <CardDescription>
                    Keeps permanent snapshots whenever departments update prices or orders
                  </CardDescription>
                </div>
                <Link href="/warehouse">
                  <Button variant="ghost" size="sm" className="h-7 text-xs">
                    Inspect DW
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Saved Row Snapshots</div>
                  <div className="text-lg font-bold mt-0.5">
                    {(intel?.syncDigest.archivedVersionsTotal ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Last Backup Time</div>
                  <div className="text-sm font-semibold mt-1 truncate">
                    {intel?.syncDigest.latestRunAt
                      ? new Date(intel.syncDigest.latestRunAt).toLocaleString()
                      : "Pending sync"}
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
                      <span className="rounded border px-2 py-0.5 text-[10px] font-medium select-none">
                        +{rc.count.toLocaleString()} saved
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Click Sync Warehouse to save full snapshots of all department tables.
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
                    Physical Items Low in Stock
                  </CardTitle>
                  <CardDescription>
                    Print books and apparel running below minimum stock (digital items excluded)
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
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] font-semibold select-none ${
                        item.stock === 0
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {item.stock} left
                    </span>
                  </div>
                ))
              ) : (
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 py-2">
                  <TrendingUp className="h-4 w-4" />
                  <span>
                    All tracked physical items are safely stocked above minimum levels.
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
