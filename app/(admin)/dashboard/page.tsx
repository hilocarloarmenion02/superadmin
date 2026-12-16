"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import {
  BarChartSvg,
  DonutPieChartSvg,
  ForecastLineChartSvg,
  MultiOrgLineChartSvg,
  StackedShareBar,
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
  Database,
  FileText,
  History,
  ShieldAlert,
  Sparkles,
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

type DeptTab = "merchandise" | "manga" | "anime";

function levelBorder(level: VerdictLevel) {
  return level === "good"
    ? "border-l-4 border-l-emerald-500"
    : level === "bad"
      ? "border-l-4 border-l-rose-500"
      : "border-l-4 border-l-amber-500";
}

function levelNumText(level: VerdictLevel) {
  return level === "good"
    ? "text-emerald-600 dark:text-emerald-400"
    : level === "bad"
      ? "text-rose-600 dark:text-rose-400"
      : "text-amber-600 dark:text-amber-400";
}

function splitCurrency(formatted: string) {
  const m = formatted.match(/^([+\-−]?[₱$])(.*)$/);
  return m ? { prefix: m[1], digits: m[2] } : { prefix: "", digits: formatted };
}

function ColoredCurrency({
  formatted,
  level,
}: {
  formatted: string;
  level: VerdictLevel;
}) {
  const { prefix, digits } = splitCurrency(formatted);
  return (
    <>
      <span>{prefix}</span>
      <span className={levelNumText(level)}>{digits}</span>
    </>
  );
}

export default function DashboardOverviewPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");
  const [trajectoryTab, setTrajectoryTab] = useState<
    "yoy" | "forecast" | "fulfillment" | "compare"
  >("yoy");
  const [deptTab, setDeptTab] = useState<DeptTab>("merchandise");
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState<string | null>(null);

  const intel = snapshot.intelligence;
  const wf = intel?.waterfall;
  const supply = intel?.supplyHealth;
  const audience = intel?.audienceHealth;
  const retention = intel?.buyerRetention;
  const catalogProd = intel?.catalogProductivity;
  const provenance = intel?.dataProvenance;

  const scopedTxs = useMemo(
    () => filterTransactionsByTimeframe(snapshot.transactions, timeframe),
    [snapshot.transactions, timeframe],
  );

  const realizedScopedTxs = useMemo(
    () => scopedTxs.filter((t) => isRealizedTransaction(t)),
    [scopedTxs],
  );

  // Scoped P&L & Org Mix matching active Timeframe pill
  const scopedFinancials = useMemo(() => {
    const nowMs = Date.now();
    const bounds = getTimeframeBounds(timeframe, nowMs);
    const inBounds = (iso: string) => {
      const ms = new Date(iso).getTime();
      if (!Number.isFinite(ms) || ms > nowMs) return false;
      return !bounds || ms >= bounds.startMs;
    };

    const mangaGross = realizedScopedTxs
      .filter((t) => t.orgSlug === "manga")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const merchGross = realizedScopedTxs
      .filter((t) => t.orgSlug === "merchandise")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const animePayGross = realizedScopedTxs
      .filter((t) => t.orgSlug === "anime")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const animeMrr = snapshot.subscriptionFacts
      .filter((f) => f.activeCount > 0)
      .reduce((s, f) => s + f.mrrUsd, 0);
    const animeEffective =
      timeframe === "all" ? animeMrr : animePayGross;

    const grossUsd =
      timeframe === "all" && wf
        ? wf.grossRealizedUsd
        : mangaGross + merchGross + animePayGross;
    const cogsUsd =
      timeframe === "all" && wf
        ? wf.cogsUsd
        : realizedScopedTxs
            .filter((t) => t.orgSlug !== "anime")
            .reduce((s, t) => s + (t.unitCostUsd ?? 0) * t.quantity, 0);
    const opExUsd =
      timeframe === "all" && wf
        ? wf.opExUsd
        : (snapshot.ops?.operatingExpenses ?? [])
            .filter((e) => inBounds(e.expenseDate))
            .reduce((s, e) => s + e.amountUsd, 0);
    const returnsUsd =
      timeframe === "all" && wf
        ? wf.returnsRefundsUsd
        : (snapshot.ops?.returnsRefunds ?? [])
            .filter((r) => r.status.toLowerCase() !== "rejected" && inBounds(r.createdAt))
            .reduce((s, r) => s + r.refundAmountUsd, 0);

    const storeScopedTxs = scopedTxs.filter((t) => t.orgSlug !== "anime");
    const cancelledTxs = storeScopedTxs.filter((t) => !isRealizedTransaction(t));
    const cancelledLostUsd =
      timeframe === "all" && wf
        ? wf.cancelledLostUsd
        : cancelledTxs.reduce((s, t) => s + t.totalAmountUsd, 0);
    const completionPct =
      storeScopedTxs.length > 0
        ? Number(
            (
              ((storeScopedTxs.length - cancelledTxs.length) / storeScopedTxs.length) *
              100
            ).toFixed(1),
          )
        : 100;

    const netProfitUsd = Number(
      (grossUsd - cogsUsd - opExUsd - returnsUsd).toFixed(2),
    );
    const netMarginPct =
      grossUsd > 0 ? Number(((netProfitUsd / grossUsd) * 100).toFixed(1)) : 0;

    const orgTotal = Math.max(mangaGross + merchGross + animeEffective, 0.01);
    const orgSlices = [
      {
        label: "Merchandise (LOXADA ACM)",
        value: Number(merchGross.toFixed(2)),
        sharePct: Number(((merchGross / orgTotal) * 100).toFixed(1)),
      },
      {
        label: "Manga & Light Novel",
        value: Number(mangaGross.toFixed(2)),
        sharePct: Number(((mangaGross / orgTotal) * 100).toFixed(1)),
      },
      {
        label: "Anime Streaming",
        value: Number(animeEffective.toFixed(2)),
        sharePct: Number(((animeEffective / orgTotal) * 100).toFixed(1)),
      },
    ];

    // Scoped Unit Economics Scorecard rows synchronized with timeframe pills
    const buildScopedUnitRow = (
      orgSlug: string,
      orgCode: string,
      orgName: string,
    ) => {
      const orgAll = scopedTxs.filter((t) => t.orgSlug === orgSlug);
      const orgRealized = orgAll.filter((t) => isRealizedTransaction(t));
      const orgCancelled = orgAll.filter(
        (t) =>
          !isRealizedTransaction(t) &&
          !(orgSlug === "anime" && t.paymentStatus === "pending"),
      ).length;
      const uGross =
        orgSlug === "anime"
          ? timeframe === "all"
            ? Math.max(orgRealized.reduce((s, t) => s + t.totalAmountUsd, 0), animeMrr)
            : orgRealized.reduce((s, t) => s + t.totalAmountUsd, 0)
          : orgRealized.reduce((s, t) => s + t.totalAmountUsd, 0);
      const uCogs =
        orgSlug === "anime"
          ? 0
          : orgRealized.reduce((s, t) => s + (t.unitCostUsd ?? 0) * t.quantity, 0);
      const uOpEx =
        orgSlug === "manga"
          ? (snapshot.ops?.operatingExpenses ?? [])
              .filter((e) => inBounds(e.expenseDate))
              .reduce((s, e) => s + e.amountUsd, 0)
          : 0;
      const uReturns =
        orgSlug === "anime"
          ? 0
          : (snapshot.ops?.returnsRefunds ?? [])
              .filter(
                (r) =>
                  r.orgSlug === orgSlug &&
                  r.status.toLowerCase() !== "rejected" &&
                  inBounds(r.createdAt),
              )
              .reduce((s, r) => s + r.refundAmountUsd, 0);
      const uNet = Number((uGross - uCogs - uOpEx - uReturns).toFixed(2));
      const uMargin =
        uGross > 0 ? Number(((uNet / uGross) * 100).toFixed(1)) : 0;
      const uCancelPct =
        orgAll.length > 0
          ? Number(((orgCancelled / orgAll.length) * 100).toFixed(1))
          : 0;
      const verdict: "good" | "watch" | "bad" =
        uNet < 0 || uCancelPct >= 15
          ? "bad"
          : uGross < 50 || uMargin < 15 || uCancelPct >= 8
            ? "watch"
            : "good";
      return {
        orgSlug,
        orgCode,
        orgName,
        grossUsd: Number(uGross.toFixed(2)),
        sharePct: Number(((uGross / orgTotal) * 100).toFixed(1)),
        cogsUsd: Number(uCogs.toFixed(2)),
        opExUsd: Number(uOpEx.toFixed(2)),
        returnsUsd: Number(uReturns.toFixed(2)),
        netProfitUsd: uNet,
        netMarginPct: uMargin,
        orderCount: orgAll.length,
        cancelledCount: orgCancelled,
        cancelRatePct: uCancelPct,
        verdict,
      };
    };

    const scopedUnitRows =
      timeframe === "all" && intel?.unitEconomics?.length
        ? intel.unitEconomics
        : [
            buildScopedUnitRow("merchandise", "ORG-C", "Merchandise (LOXADA ACM)"),
            buildScopedUnitRow("manga", "ORG-A", "Manga & Light Novel"),
            buildScopedUnitRow("anime", "ORG-B", "Anime Streaming"),
          ];

    return {
      grossUsd,
      cogsUsd,
      opExUsd,
      returnsUsd,
      netProfitUsd,
      netMarginPct,
      totalStoreLines: storeScopedTxs.length,
      cancelledCount:
        timeframe === "all" && wf ? wf.cancelledCount : cancelledTxs.length,
      cancelledLostUsd,
      completionPct,
      orgSlices,
      scopedUnitRows,
    };
  }, [timeframe, wf, intel?.unitEconomics, scopedTxs, realizedScopedTxs, snapshot.subscriptionFacts, snapshot.ops]);

  const forecastPoints = useMemo(
    () =>
      computeSalesForecast(snapshot.transactions, snapshot.subscriptionFacts),
    [snapshot.transactions, snapshot.subscriptionFacts],
  );

  const waterfallSteps = useMemo(
    () => [
      {
        label: "Total Collected",
        amount: scopedFinancials.grossUsd,
        kind: "start" as const,
      },
      {
        label: "- Item Cost (COGS)",
        amount: -scopedFinancials.cogsUsd,
        kind: "minus" as const,
      },
      {
        label: "- Operating Expenses",
        amount: -scopedFinancials.opExUsd,
        kind: "minus" as const,
      },
      {
        label: "- Returns & Refunds",
        amount: -scopedFinancials.returnsUsd,
        kind: "minus" as const,
      },
      {
        label: "Profit Kept",
        amount: scopedFinancials.netProfitUsd,
        kind: "end" as const,
      },
    ],
    [scopedFinancials],
  );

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

  // Strict physical-only low stock list (placed inside Zone 2 Department box!)
  const physicalAlerts = useMemo(() => {
    const prodIdsWithVariants = new Set(snapshot.variants.map((v) => v.productId));
    const varAlerts = snapshot.variants
      .filter(
        (v) =>
          v.orgSlug !== "anime" &&
          v.stock <= v.reorderThreshold &&
          !(v.sizeOrFormat || "").toLowerCase().includes("digital"),
      )
      .map((v) => ({
        id: `var-${v.id}`,
        orgSlug: v.orgSlug,
        name: v.productName,
        stock: v.stock,
        detail: `${v.orgSlug === "manga" ? "Edition" : "Size"}: ${v.sizeOrFormat} (min ${v.reorderThreshold})`,
      }));
    const prodAlerts = snapshot.products
      .filter((p) => {
        if (p.orgSlug === "anime") return false;
        if ((p.formatOrSize || "").toLowerCase().includes("digital"))
          return false;
        if (prodIdsWithVariants.has(p.id)) return false;
        return p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold;
      })
      .map((p) => ({
        id: p.id,
        orgSlug: p.orgSlug,
        name: p.name,
        stock: p.stockQty,
        detail: `${p.orgSlug === "manga" ? "Format" : "Size"}: ${p.formatOrSize || "Physical"} (min ${p.reorderThreshold})`,
      }));
    return [...varAlerts, ...prodAlerts].sort((a, b) => a.stock - b.stock);
  }, [snapshot.products, snapshot.variants]);

  // ZONE 1 VERDICTS (Superadmin Cross-Company & Multi-Year)
  const sortedSlices = [...scopedFinancials.orgSlices].sort(
    (a, b) => b.sharePct - a.sharePct,
  );
  const leadingOrg = sortedSlices[0];
  const animeSlice = scopedFinancials.orgSlices.find((s) =>
    s.label.toLowerCase().includes("anime"),
  );
  const orgMixVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !leadingOrg || scopedFinancials.grossUsd <= 0
    ? {
        level: "watch",
        headline: "No division sales yet in this timeframe",
        detail: "Select a wider timeframe.",
      }
    : leadingOrg.sharePct >= 70
      ? {
          level: "watch",
          headline: `${leadingOrg.label} carries ${leadingOrg.sharePct}% of company revenue`,
          detail: `${leadingOrg.label} brings in ${leadingOrg.sharePct}% of company sales while ${animeSlice?.label ?? "Anime"} contributes ${animeSlice?.sharePct ?? 0}%. Growing secondary divisions lowers reliance on one store.`,
        }
      : {
          level: "good",
          headline: `Balanced division mix (${leadingOrg.label}: ${leadingOrg.sharePct}%)`,
          detail: `No single division exceeds the 70% over-reliance threshold for the selected timeframe.`,
        };

  const activeTimeLabel =
    TIMEFRAMES.find((t) => t.key === timeframe)?.label ?? "All Time";
  const profitVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = scopedFinancials.grossUsd <= 0
    ? {
        level: "watch",
        headline: `No realized sales in ${activeTimeLabel}`,
        detail: "Select a wider window or wait for completed orders.",
      }
    : scopedFinancials.netProfitUsd < 0
      ? {
          level: "bad",
          headline: `Net loss of ${money(scopedFinancials.netProfitUsd)} in ${activeTimeLabel}`,
          detail: `Item costs, expenses, and refunds exceeded realized sales during ${activeTimeLabel}.`,
        }
      : scopedFinancials.netMarginPct >= 20
        ? {
            level: "good",
            headline: `Healthy group margin (${scopedFinancials.netMarginPct.toFixed(1)}% kept)`,
            detail: `Out of ${money(scopedFinancials.grossUsd)} collected in ${activeTimeLabel}, ${money(scopedFinancials.netProfitUsd)} remained as net profit.`,
          }
        : {
            level: "watch",
            headline: `Thin margin (${scopedFinancials.netMarginPct.toFixed(1)}% kept)`,
            detail: `Direct item costs and expenses absorbed most of ${activeTimeLabel} revenue.`,
          };

  const perfYears = (intel?.yearlyPerformance ?? []).map((y) => y.year);
  const yearSpanLabel =
    perfYears.length > 1
      ? `${perfYears[0]}–${perfYears[perfYears.length - 1]}`
      : perfYears[0] || "Multi-Year";
  const latestYr = intel?.yearlyPerformance?.[intel.yearlyPerformance.length - 1];
  const yoyVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !latestYr || latestYr.yoyGrowthPct === null
    ? {
        level: "watch",
        headline: "Multi-year trend loaded",
        detail: `Shows annual revenue trajectory across ${yearSpanLabel}.`,
      }
    : latestYr.yoyGrowthPct >= 0
      ? {
          level: "good",
          headline: `${latestYr.year} grew +${latestYr.yoyGrowthPct}% vs. prior year`,
          detail: `Combined stores generated ${money(latestYr.grossUsd)} across ${latestYr.orders.toLocaleString()} orders in ${latestYr.year}.`,
        }
      : {
          level: "bad",
          headline: `${latestYr.year} dropped ${latestYr.yoyGrowthPct}% vs. prior year`,
          detail: `Total company revenue fell compared to last year — check which unit slowed in the scorecard below.`,
        };

  const badMonths = recentMonthlyOps.filter((m) => m.statusFlag === "danger");
  const primaryBad = badMonths[0];
  const monthlyVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } =
    badMonths.length > 0 && primaryBad
      ? {
          level: "bad",
          headline: `${badMonths.length} problem month(s) flagged: ${badMonths.map((m) => m.month).join(", ")}`,
          detail:
            primaryBad.lossCause === "cancellations"
              ? `${primaryBad.month} dropped to ${money(primaryBad.netProfitUsd)} due to ${primaryBad.cancelReturnPct.toFixed(1)}% order cancellations & returns.`
              : `${primaryBad.month} ended at ${money(primaryBad.netProfitUsd)} because operating expenses & refunds (${money(primaryBad.opExAndReturnsUsd)}) exceeded that month's order gross margin (${primaryBad.cancelReturnPct.toFixed(1)}% cancel/return).`,
        }
      : {
          level: "good",
          headline: "All 12 recent months are profitable & healthy",
          detail: "Steady fulfillment and positive net margin across the group.",
        };

  const projForecast = forecastPoints.filter((p) => p.actualUsd === null);
  const lastActualForecast = [...forecastPoints]
    .reverse()
    .find((p) => p.actualUsd !== null);
  const nextMonthProj = projForecast[0];
  const forecastVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !nextMonthProj
    ? {
        level: "watch",
        headline: "Need more monthly history for projection",
        detail: "Once multiple months finish, the dashed blue trend shows the next 3 months.",
      }
    : (nextMonthProj.projectedUsd >= (lastActualForecast?.actualUsd ?? 0)
        ? {
            level: "good",
            headline: `Projected next month (${nextMonthProj.period.replace(" (Proj)", "")}): ${money(nextMonthProj.projectedUsd)}`,
            detail: `Dashed blue line estimates the next 3 months upward from recent actual monthly sales.`,
          }
        : {
            level: "watch",
            headline: `Projected cool-down in ${nextMonthProj.period.replace(" (Proj)", "")}: ${money(nextMonthProj.projectedUsd)}`,
            detail: `Following recent holiday/promo spikes, the trend projects normal baseline demand unless new drops launch.`,
          });

  const avgFulfillPct =
    fulfillmentPoints.length > 0
      ? Number(
          (
            fulfillmentPoints.reduce((s, p) => s + p.value, 0) /
            fulfillmentPoints.length
          ).toFixed(1),
        )
      : 100;
  const fulfillmentVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } =
    avgFulfillPct >= 90
      ? {
          level: "good",
          headline: `${avgFulfillPct}% of orders fulfilled cleanly over the past 12 months`,
          detail: "Very low cancellation loss across the combined stores.",
        }
      : {
          level: "bad",
          headline: `Fulfillment dropped to ${avgFulfillPct}% average`,
          detail: "High cancellations/returns reduced realized revenue across recent months.",
        };

  const orgSeries = intel?.monthlyOrgSeries ?? [];
  const lastOrgPt = orgSeries[orgSeries.length - 1];
  const threeLineVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !lastOrgPt
    ? {
        level: "watch",
        headline: "Waiting for monthly unit comparison history",
        detail: "Sync warehouse to compare Merchandise, Manga & Anime side by side.",
      }
    : {
        level: "watch",
        headline: `Merchandise leads (${money(lastOrgPt.merchUsd)}) ahead of Manga (${money(lastOrgPt.mangaUsd)}) & Anime (${money(lastOrgPt.animeUsd)})`,
        detail: `Shows the gap over 18 months: Merchandise spikes sharply on physical drops, Manga holds a steady base, and Anime remains small.`,
      };

  const activeTrajectoryVerdict =
    trajectoryTab === "yoy"
      ? yoyVerdict
      : trajectoryTab === "forecast"
        ? forecastVerdict
        : trajectoryTab === "fulfillment"
          ? fulfillmentVerdict
          : threeLineVerdict;

  const mangaPrintUsd = audience?.mangaPrintRevUsd ?? 0;

  const mangaUnit = intel?.unitEconomics.find((u) => u.orgSlug === "manga");
  const mangaVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = !mangaUnit
    ? {
        level: "watch",
        headline: "No Manga revenue synced yet",
        detail: "Run sync to calculate Manga expenses and print vs digital margins.",
      }
    : mangaUnit.netProfitUsd <= 0 || mangaUnit.netMarginPct < 15
      ? {
          level: "bad",
          headline: `Manga keeps only ${mangaUnit.netMarginPct}% profit after expenses (${money(mangaUnit.netProfitUsd)})`,
          detail: `Operating expenses (${money(mangaUnit.opExUsd)}) and item costs (${money(mangaUnit.cogsUsd)}) consume most print earnings — push higher-margin digital chapters.`,
        }
      : {
          level: "good",
          headline: `Manga keeps ${mangaUnit.netMarginPct}% net margin (${money(mangaUnit.netProfitUsd)} profit)`,
          detail: `Print volumes drive most sales (${money(mangaPrintUsd)}) while operating costs stay controlled at ${money(mangaUnit.opExUsd)}.`,
        };

  const animeUnit = intel?.unitEconomics.find((u) => u.orgSlug === "anime");
  const animeTotalSubs = audience?.animeTotalSubs ?? 0;
  const animePaidSubs = audience?.animePaidSubs ?? 0;
  const animePaidPct =
    animeTotalSubs > 0 ? Math.round((animePaidSubs / animeTotalSubs) * 100) : 0;
  const animeEng = snapshot.engagementFacts.filter((e) => e.orgSlug === "anime");
  const totalAnimeEpisodes = animeEng.reduce(
    (s, e) => s + (e.episodeOrChapterCount ?? 0),
    0,
  );
  const ratedAnime = animeEng.filter((e) => (e.rating ?? 0) > 0);
  const avgAnimeRating =
    ratedAnime.length > 0
      ? Number(
          (
            ratedAnime.reduce((s, e) => s + e.rating, 0) / ratedAnime.length
          ).toFixed(1),
        )
      : 0;
  const animeVerdict: {
    level: VerdictLevel;
    headline: string;
    detail: string;
  } = (audience?.animePendingPayCount ?? 0) > 0
    ? {
        level: "watch",
        headline: `${audience?.animePendingPayCount} GCash/manual receipt(s) waiting for admin verification (${animePaidSubs}/${animeTotalSubs} subs paid)`,
        detail: `Collected ${money(audience?.animeApprovedPayUsd ?? 0)} so far (${animePaidPct}% paid tier rate). Approving pending receipts unlocks streaming revenue immediately.`,
      }
    : animePaidSubs > 0
      ? {
          level: "good",
          headline: `${animePaidPct}% of Anime subscribers are on paid tiers (${animePaidSubs} of ${animeTotalSubs})`,
          detail: `${money(audience?.animeApprovedPayUsd ?? 0)} collected across ${animeUnit?.orderCount ?? 0} verified payments, avg rating ${avgAnimeRating}/10 across ${totalAnimeEpisodes} episodes.`,
        }
      : {
          level: "bad",
          headline: "No paid Anime subscribers recorded yet",
          detail: "All active users are currently on free tiers — promote Standard/Premium plans.",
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

  const topMerchFranchise = intel?.merchFranchisesPie?.[0];

  const ipFlywheelVerdict = useMemo(() => {
    const cov = intel?.franchiseCoverage ?? [];
    if (cov.length === 0) {
      return {
        level: "watch" as const,
        headline: "Sync warehouse data to match IPs across all 3 stores",
        detail: "Once Manga, Anime, and Merchandise catalogs are synced, untied franchise hits appear here.",
      };
    }
    const merchNoAnime = cov.find(
      (r) => r.merchRevenueUsd > 0 && r.animeEpisodes === 0,
    );
    const animeNoMerch = cov.find(
      (r) => r.animeEpisodes > 0 && r.merchRevenueUsd < 50,
    );
    const bridgeHits = cov.filter(
      (r) => r.animeEpisodes > 0 && r.merchRevenueUsd > 0,
    ).length;
    if (!merchNoAnime && !animeNoMerch) {
      return {
        level: "good" as const,
        headline: `Top ${bridgeHits} franchises are active across multiple divisions`,
        detail: "Key series already generate combined Merch sales and streaming audience engagement.",
      };
    }
    return {
      level: "watch" as const,
      headline: `${cov.length} hit series aren't monetized across all 3 units`,
      detail: `${merchNoAnime ? `${merchNoAnime.franchise} earns ${money(merchNoAnime.merchRevenueUsd)} in Merch with 0 Anime episodes. ` : ""}${animeNoMerch ? `${animeNoMerch.franchise} is streaming (${animeNoMerch.animeRating.toFixed(1)}/10) with ${money(animeNoMerch.merchRevenueUsd)} Merch sales.` : ""}`.trim(),
    };
  }, [intel?.franchiseCoverage, money]);

  const worstRecentMonth = useMemo(() => {
    const months = intel?.monthlyOps ?? [];
    return [...months]
      .filter((m) => m.netProfitUsd < 0 || m.cancelReturnPct >= 15)
      .sort((a, b) => a.netProfitUsd - b.netProfitUsd)[0];
  }, [intel?.monthlyOps]);

  return (
    <div className="space-y-8">
      {/* Global Overview Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              Company Overview
            </h1>
            <Badge
              variant="outline"
              className="text-[11px] font-medium gap-1.5"
              title={
                intel?.dataMode === "warehouse"
                  ? "Viewing permanent 4-year Historical Warehouse snapshot"
                  : "Viewing fresh live store data pulled from all 3 department DBs"
              }
            >
              <Database className="h-3 w-3 text-indigo-500" />
              {intel?.dataMode === "warehouse"
                ? "Saved Warehouse (4-Yr)"
                : "Live Store Data"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Morning executive briefing across Manga, Anime, and Merchandise, plus individual department monitors below.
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
          <Link href="/olap?row=series&col=organization">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <BarChart3 className="h-3.5 w-3.5" />
              OLAP Breakdown
            </Button>
          </Link>
          <Link href="/reports">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <FileText className="h-3.5 w-3.5" />
              Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Executive Morning Briefing + Scope Color Legend */}
      <section className="rounded-xl border bg-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-tight">
              Executive Morning Briefing
            </h2>
            <p className="text-xs text-muted-foreground">
              The 3 most important signals across Loxada right now — click any signal to investigate.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Green = Healthy
            </span>
            <span className="inline-flex items-center gap-1.5 rounded bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Yellow = Needs Attention
            </span>
            <span className="inline-flex items-center gap-1.5 rounded bg-rose-500/15 px-2 py-0.5 text-rose-700 dark:text-rose-300">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Red = Problem / Risk
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <Link
            href="/reports"
            className="rounded-lg border p-3 hover:bg-muted/40 transition-colors space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase text-[10px] text-emerald-600 dark:text-emerald-400">
                1. Money &amp; Margin
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="font-semibold text-sm">
              <ColoredCurrency
                formatted={money(scopedFinancials.netProfitUsd)}
                level={profitVerdict.level}
              />{" "}
              profit kept (
              <span className={levelNumText(profitVerdict.level)}>
                {scopedFinancials.netMarginPct.toFixed(1)}
              </span>
              %)
            </p>
            <p className="text-muted-foreground">
              From {money(scopedFinancials.grossUsd)} collected ({TIMEFRAMES.find((t) => t.key === timeframe)?.label}). Click for full P&amp;L.
            </p>
          </Link>

          <Link
            href={
              worstRecentMonth?.lossCause === "opex_overrun"
                ? "/reports"
                : worstRecentMonth
                  ? "/transactions?org=merchandise&status=cancelled"
                  : "/inventory"
            }
            className="rounded-lg border p-3 hover:bg-muted/40 transition-colors space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase text-[10px] text-rose-600 dark:text-rose-400">
                2. Biggest Profit Leak
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="font-semibold text-sm">
              {worstRecentMonth
                ? worstRecentMonth.lossCause === "opex_overrun"
                  ? `${worstRecentMonth.month}: ${money(worstRecentMonth.netProfitUsd)} net loss`
                  : `${worstRecentMonth.month}: ${worstRecentMonth.cancelReturnPct.toFixed(1)}% cancel/return`
                : `${scopedFinancials.cancelledCount} cancelled orders (${money(scopedFinancials.cancelledLostUsd)})`}
            </p>
            <p className="text-muted-foreground">
              {worstRecentMonth
                ? worstRecentMonth.lossCause === "opex_overrun"
                  ? `Expenses & refunds (${money(worstRecentMonth.opExAndReturnsUsd)}) exceeded margin. View P&L.`
                  : `Month profit dropped to ${money(worstRecentMonth.netProfitUsd)}. Inspect cancelled orders.`
                : "Inspect cancelled orders & restock delays."}
            </p>
          </Link>

          <Link
            href="/insights"
            className="rounded-lg border p-3 hover:bg-muted/40 transition-colors space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase text-[10px] text-amber-600 dark:text-amber-400">
                3. #1 Growth Opportunity
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="font-semibold text-sm">
              {(retention?.crossOrgOverlapCount ?? 0) === 0
                ? "0 shared buyers across stores yet"
                : `${retention?.crossOrgOverlapCount} multi-brand buyers active`}
            </p>
            <p className="text-muted-foreground">
              {catalogProd
                ? `${catalogProd.unsoldPct}% of listed items have 0 sales. View tie-in ideas.`
                : "Review cross-store IPs and team recommendations."}
            </p>
          </Link>
        </div>
      </section>

      {/* Executive Group & Multi-Year Analytics */}
      <section className="rounded-xl border bg-card/40 p-4 sm:p-6 space-y-6">
        {/* 1A: 4 Executive Pulse KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card className={`${levelBorder(profitVerdict.level)} bg-card`}>
            <CardHeader className="pb-1.5">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">
                  Are We Making Money Overall?
                </CardTitle>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground shrink-0">
                  {activeTimeLabel}
                </span>
              </div>
              <CardDescription className="text-[11px]">
                Combined group sales &amp; profit
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-[10px] font-medium uppercase text-muted-foreground">
                    Gross Sales Collected
                  </div>
                  <span className="text-2xl font-bold tracking-tight">
                    <ColoredCurrency
                      formatted={money(scopedFinancials.grossUsd)}
                      level={profitVerdict.level}
                    />
                  </span>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                    profitVerdict.level === "good"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : profitVerdict.level === "bad"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  <span className={levelNumText(profitVerdict.level)}>
                    {scopedFinancials.netMarginPct.toFixed(1)}
                  </span>
                  <span className="text-foreground">% Net Margin</span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Profit kept:{" "}
                <strong className="text-foreground">
                  <ColoredCurrency
                    formatted={money(scopedFinancials.netProfitUsd)}
                    level={profitVerdict.level}
                  />
                </strong>{" "}
                <abbr
                  title="COGS = cost to buy or print goods sold; OpEx = operating expenses like printing, marketing, hosting, shipping, and royalties."
                  className="underline decoration-dotted cursor-help"
                >
                  (after {money(scopedFinancials.cogsUsd)} item cost &amp;{" "}
                  {money(scopedFinancials.opExUsd)} expenses)
                </abbr>
              </p>
            </CardContent>
          </Card>

          <Link href="/transactions" className="block">
            {(() => {
              const compLevel: VerdictLevel =
                scopedFinancials.completionPct >= 90
                  ? "good"
                  : scopedFinancials.completionPct >= 80
                    ? "watch"
                    : "bad";
              return (
                <Card
                  className={`${levelBorder(compLevel)} bg-card hover:bg-muted/20 transition-colors h-full`}
                >
                  <CardHeader className="pb-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold">
                        Order Completion Health
                      </CardTitle>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground shrink-0">
                        {activeTimeLabel}
                      </span>
                    </div>
                    <CardDescription className="text-[11px]">
                      Fulfilled store line items vs. cancellations
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-medium uppercase text-muted-foreground">
                          Fulfillment Rate
                        </div>
                        <span className="text-2xl font-bold tracking-tight">
                          <span className={levelNumText(compLevel)}>
                            {scopedFinancials.completionPct}
                          </span>
                          <span>% Completed</span>
                        </span>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                          compLevel === "good"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : compLevel === "bad"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {compLevel === "good" ? "Healthy" : compLevel === "watch" ? "Watch" : "High Cancel"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <span className={scopedFinancials.cancelledCount > 0 ? levelNumText("bad") : ""}>
                        {scopedFinancials.cancelledCount.toLocaleString()}
                      </span>{" "}
                      cancelled lines (
                      <ColoredCurrency
                        formatted={money(scopedFinancials.cancelledLostUsd)}
                        level={scopedFinancials.cancelledLostUsd > 0 ? "bad" : "good"}
                      />{" "}
                      lost) across{" "}
                      {scopedFinancials.totalStoreLines.toLocaleString()} items
                    </p>
                  </CardContent>
                </Card>
              );
            })()}
          </Link>

          {(() => {
            const yoyLevel: VerdictLevel =
              !latestYr || latestYr.yoyGrowthPct === null
                ? "watch"
                : latestYr.yoyGrowthPct >= 0
                  ? "good"
                  : "bad";
            return (
              <Card className={`${levelBorder(yoyLevel)} bg-card`}>
                <CardHeader className="pb-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold">
                      Year-over-Year Growth
                    </CardTitle>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground shrink-0">
                      {yearSpanLabel}
                    </span>
                  </div>
                  <CardDescription className="text-[11px]">
                    {latestYr
                      ? `${latestYr.year} realized group revenue vs. prior year`
                      : `Annual consolidated sales (${yearSpanLabel})`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-medium uppercase text-muted-foreground">
                        {latestYr ? `${latestYr.year} Annual Sales Pace` : "Annual Pace"}
                      </div>
                      <span className="text-2xl font-bold tracking-tight">
                        {latestYr && latestYr.yoyGrowthPct !== null ? (
                          <>
                            <span className={levelNumText(yoyLevel)}>
                              {latestYr.yoyGrowthPct >= 0 ? "+" : ""}
                              {latestYr.yoyGrowthPct}
                            </span>
                            <span>% YoY</span>
                          </>
                        ) : latestYr ? (
                          <ColoredCurrency
                            formatted={money(latestYr.grossUsd)}
                            level={yoyLevel}
                          />
                        ) : (
                          "—"
                        )}
                      </span>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                        yoyLevel === "good"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : yoyLevel === "bad"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {yoyLevel === "good" ? "Growing" : yoyLevel === "bad" ? "Slowing" : "Base"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {latestYr
                      ? `${latestYr.year}: ${money(latestYr.grossUsd)} across ${latestYr.orders.toLocaleString()} orders`
                      : "Waiting for multi-year archive"}
                  </p>
                </CardContent>
              </Card>
            );
          })()}

          <Link href="/customers" className="block">
            {(() => {
              const audLevel: VerdictLevel =
                (audience?.animePendingPayCount ?? 0) > 0 ||
                (retention?.crossOrgOverlapCount ?? 0) === 0
                  ? "watch"
                  : "good";
              return (
                <Card
                  className={`${levelBorder(audLevel)} bg-card hover:bg-muted/20 transition-colors h-full`}
                >
                  <CardHeader className="pb-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold">
                        Audience Reach &amp; Paid Subs
                      </CardTitle>
                    </div>
                    <CardDescription className="text-[11px]">
                      Active paying buyers &amp; Anime streaming conversion
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-medium uppercase text-muted-foreground">
                          Paying Store Accounts
                        </div>
                        <span className="text-2xl font-bold tracking-tight">
                          <span className={levelNumText("good")}>
                            {(audience?.totalPayingBuyers ?? 0).toLocaleString()}
                          </span>{" "}
                          <span>Buyers</span>
                        </span>
                      </div>
                      <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-bold uppercase select-none">
                        <span className={levelNumText(animePaidPct >= 50 ? "good" : "watch")}>
                          {audience?.animePaidSubs ?? 0}
                        </span>
                        <span className="text-muted-foreground">
                          /{audience?.animeTotalSubs ?? 0} Anime Paid
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <span className={levelNumText((retention?.crossOrgOverlapCount ?? 0) > 0 ? "good" : "watch")}>
                        {retention?.crossOrgOverlapCount ?? 0}
                      </span>{" "}
                      bought 2+ stores •{" "}
                      <span className={levelNumText((audience?.animePendingPayCount ?? 0) > 0 ? "watch" : "good")}>
                        {audience?.animePendingPayCount ?? 0}
                      </span>{" "}
                      Anime slip(s) awaiting review
                    </p>
                  </CardContent>
                </Card>
              );
            })()}
          </Link>
        </div>

        {/* 1B: Visual Trio — Unit Share Donut + Profit Waterfall + 4-Year YoY / Forecast / 3-Line */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className={levelBorder(orgMixVerdict.level)}>
            <CardHeader className="pb-3 space-y-2.5">
              <div>
                <CardTitle className="text-base">
                  Which Business Division Carries the Company?
                </CardTitle>
                <CardDescription>
                  Revenue split &amp; peso sales across Merchandise, Manga, and Anime ({activeTimeLabel})
                </CardDescription>
              </div>
              <AnalyticsVerdict {...orgMixVerdict} />
            </CardHeader>
            <CardContent>
              <DonutPieChartSvg
                slices={scopedFinancials.orgSlices.map((x) => ({
                  ...x,
                  level:
                    x.sharePct >= 70
                      ? "watch"
                      : x.sharePct > 0
                        ? "good"
                        : "bad",
                }))}
                centerLabel="Combined Sales"
                centerValue={money(
                  scopedFinancials.orgSlices.reduce((s, x) => s + x.value, 0),
                )}
                valueFormatter={money}
                itemHeading="Business Division"
                amountHeading="Sales"
              />
            </CardContent>
          </Card>

          <Card className={levelBorder(profitVerdict.level)}>
            <CardHeader className="pb-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Where Did Every Peso Go?
                  </CardTitle>
                  <CardDescription>
                    Combined sales minus item cost, expenses &amp; returns ({activeTimeLabel})
                  </CardDescription>
                </div>
              </div>
              <AnalyticsVerdict {...profitVerdict} />
            </CardHeader>
            <CardContent>
              {scopedFinancials.grossUsd > 0 ? (
                <WaterfallBridgeSvg
                  steps={waterfallSteps}
                  valueFormatter={money}
                  grossBase={scopedFinancials.grossUsd}
                />
              ) : (
                <div className="text-xs text-muted-foreground py-8 text-center">
                  No realized financial records in {activeTimeLabel}.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className={levelBorder(activeTrajectoryVerdict.level)}>
            <CardHeader className="pb-3 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    {trajectoryTab === "yoy"
                      ? "Is the Company Growing Year-over-Year?"
                      : trajectoryTab === "forecast"
                        ? "Next 3-Month Sales Projection"
                        : trajectoryTab === "compare"
                          ? "Monthly Division Revenue Gap"
                          : "Monthly Order Completion %"}
                  </CardTitle>
                  <CardDescription>
                    {trajectoryTab === "yoy"
                      ? `Annual combined sales (${yearSpanLabel}) across all divisions`
                      : trajectoryTab === "forecast"
                        ? "Solid green = actual monthly sales; Dashed blue = predicted next 3 months"
                        : trajectoryTab === "compare"
                          ? "18-month side-by-side lines for Merchandise, Manga, and Anime"
                          : "% of orders fulfilled cleanly without cancellations"}
                  </CardDescription>
                </div>
                <div className="inline-flex rounded-md border p-0.5 text-[10px] shrink-0">
                  <button
                    type="button"
                    onClick={() => setTrajectoryTab("yoy")}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      trajectoryTab === "yoy"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    4-Yr YoY
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrajectoryTab("compare")}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      trajectoryTab === "compare"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    3-Line
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrajectoryTab("forecast")}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      trajectoryTab === "forecast"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    Forecast
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrajectoryTab("fulfillment")}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      trajectoryTab === "fulfillment"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    Success %
                  </button>
                </div>
              </div>
              <AnalyticsVerdict {...activeTrajectoryVerdict} />
            </CardHeader>
            <CardContent>
              {trajectoryTab === "yoy" ? (
                <BarChartSvg
                  data={(intel?.yearlyPerformance ?? []).map((y) => ({
                    label: y.year,
                    value: y.grossUsd,
                    subLabel:
                      y.yoyGrowthPct !== null
                        ? `${y.yoyGrowthPct >= 0 ? "+" : ""}${y.yoyGrowthPct}% YoY`
                        : "Base Year",
                  }))}
                  valueFormatter={money}
                />
              ) : trajectoryTab === "compare" ? (
                <MultiOrgLineChartSvg
                  data={intel?.monthlyOrgSeries ?? []}
                  valueFormatter={money}
                />
              ) : trajectoryTab === "forecast" ? (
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

        {/* 1C: Side-by-Side Unit Economics Scorecard */}
        <Card
          className={levelBorder(
            scopedFinancials.scopedUnitRows.some((r) => r.verdict === "bad")
              ? "bad"
              : scopedFinancials.scopedUnitRows.some((r) => r.verdict === "watch")
                ? "watch"
                : "good",
          )}
        >
          <CardHeader className="pb-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  Side-by-Side Business Unit Profitability Scorecard
                </CardTitle>
                <CardDescription>
                  Compares revenue, true costs, net profit margin, and cancellation rate across Merchandise, Manga, and Anime ({activeTimeLabel})
                </CardDescription>
              </div>
              <Link href="/reports">
                <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                  Full P&amp;L <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Division</th>
                    <th className="py-2 pr-3">Sales Share %</th>
                    <th className="py-2 pr-3">Realized Sales</th>
                    <th className="py-2 pr-3">Item Cost</th>
                    <th className="py-2 pr-3">Expenses &amp; Returns</th>
                    <th className="py-2 pr-3">Profit Kept</th>
                    <th className="py-2 pr-3">Net Margin %</th>
                    <th className="py-2 pr-3">Cancel Rate (% Items)</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedFinancials.scopedUnitRows.map((u) => {
                    const marginLevel: VerdictLevel =
                      u.netMarginPct >= 20
                        ? "good"
                        : u.netMarginPct >= 10
                          ? "watch"
                          : "bad";
                    const cancelLevel: VerdictLevel =
                      u.cancelRatePct >= 15
                        ? "bad"
                        : u.cancelRatePct >= 8
                          ? "watch"
                          : "good";
                    return (
                      <tr key={u.orgSlug} className="border-b last:border-0">
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/orgs/${u.orgSlug}`}
                            className="font-semibold hover:text-primary inline-flex items-center gap-1"
                          >
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {u.orgCode}
                            </span>
                            {u.orgName}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          <span className={u.sharePct >= 70 ? levelNumText("watch") : ""}>
                            {u.sharePct}
                          </span>
                          %
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          {money(u.grossUsd)}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          {money(u.cogsUsd)}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          {money(u.opExUsd + u.returnsUsd)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          <ColoredCurrency
                            formatted={money(u.netProfitUsd)}
                            level={u.netProfitUsd > 0 ? "good" : u.netProfitUsd < 0 ? "bad" : "watch"}
                          />
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-semibold">
                          <span className={levelNumText(marginLevel)}>
                            {u.netMarginPct.toFixed(1)}
                          </span>
                          %
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          <span className={levelNumText(cancelLevel)}>
                            {u.cancelRatePct.toFixed(1)}
                          </span>
                          %
                        </td>
                        <td className="py-2.5 text-right">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase select-none ${
                              u.verdict === "bad"
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : u.verdict === "watch"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            {u.verdict === "bad"
                              ? "Risk"
                              : u.verdict === "watch"
                                ? "Needs Scale"
                                : "Healthy"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* 1D: Buyer Loyalty & Catalog Efficiency */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card
            className={levelBorder(
              retention && retention.repeatRatePct < 25 ? "watch" : "good",
            )}
          >
            <CardHeader className="pb-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Buyer Loyalty, Dormancy &amp; Silos ({yearSpanLabel})
                  </CardTitle>
                  <CardDescription>
                    Shows repeat purchase rate, inactive past buyers, and cross-store overlap
                  </CardDescription>
                </div>
                <Link href="/customers">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 shrink-0">
                    Customers <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
              {retention && (
                <AnalyticsVerdict
                  level={retention.repeatRatePct < 25 ? "watch" : "good"}
                  headline={`${retention.repeatRatePct}% of buyers come back for a 2nd order`}
                  detail={`Repeat buyers spend ${money(retention.repeatAvgSpendUsd)} on average vs. ${money(retention.oneTimeAvgSpendUsd)} for 1-time buyers (${retention.repeatRevenueSharePct}% of total revenue). ${retention.dormantBuyers180d.toLocaleString()} past buyers haven't returned in 180+ days.`}
                />
              )}
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {retention && retention.totalBuyers > 0 && (
                <StackedShareBar
                  segments={[
                    {
                      label: "Repeat Buyers Revenue",
                      value: retention.repeatRevenueSharePct,
                      colorClass: "bg-emerald-500",
                    },
                    {
                      label: "1-Time Buyers Revenue",
                      value: Math.max(0, 100 - retention.repeatRevenueSharePct),
                      colorClass: "bg-slate-400 dark:bg-slate-600",
                    },
                  ]}
                  valueFormatter={(v) => `${v.toFixed(1)}%`}
                />
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">1-Time Buyers</div>
                  <div className="text-lg font-bold mt-0.5">
                    {(retention?.oneTimeBuyers ?? 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    of {(retention?.totalBuyers ?? 0).toLocaleString()} • Avg {money(retention?.oneTimeAvgSpendUsd ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Repeat Buyers</div>
                  <div className={`text-lg font-bold mt-0.5 ${levelNumText((retention?.repeatRatePct ?? 0) >= 25 ? "good" : "watch")}`}>
                    {(retention?.repeatBuyers ?? 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    <span className={levelNumText((retention?.repeatRatePct ?? 0) >= 25 ? "good" : "watch")}>
                      {retention?.repeatRatePct ?? 0}
                    </span>
                    % • Avg {money(retention?.repeatAvgSpendUsd ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Inactive 180+ Days</div>
                  <div className={`text-lg font-bold mt-0.5 ${levelNumText((retention?.dormantBuyers180d ?? 0) > 0 ? "watch" : "good")}`}>
                    {(retention?.dormantBuyers180d ?? 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {retention && retention.totalBuyers > 0 ? (
                      <>
                        <span className={levelNumText("watch")}>
                          {((retention.dormantBuyers180d / retention.totalBuyers) * 100).toFixed(1)}
                        </span>
                        % of all buyers
                      </>
                    ) : (
                      "Re-engage target"
                    )}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Bought 2+ Stores</div>
                  <div className={`text-lg font-bold mt-0.5 ${levelNumText((retention?.crossOrgOverlapCount ?? 0) > 0 ? "good" : "bad")}`}>
                    {retention?.crossOrgOverlapCount ?? 0}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    of {(retention?.totalBuyers ?? 0).toLocaleString()} buyers
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={levelBorder(
              catalogProd && catalogProd.unsoldPct >= 50 ? "bad" : "good",
            )}
          >
            <CardHeader className="pb-3 space-y-2">
              <div>
                <CardTitle className="text-base">
                  Store Catalog Sales &amp; Unsold Items ({(catalogProd?.totalProducts ?? 0).toLocaleString()} Store SKUs)
                </CardTitle>
                <CardDescription>
                  Manga &amp; Merchandise SKUs with 1+ sale vs. 0-sale shelf items (excludes Anime streaming titles)
                </CardDescription>
              </div>
              {catalogProd && (
                <AnalyticsVerdict
                  level={catalogProd.unsoldPct >= 50 ? "bad" : "good"}
                  headline={`${catalogProd.unsoldProducts.toLocaleString()} products (${catalogProd.unsoldPct}%) have zero recorded sales`}
                  detail={`Manga sells ${catalogProd.mangaSelling}/${catalogProd.mangaTotal} products, whereas Merch sells only ${catalogProd.merchSelling}/${catalogProd.merchTotal} — and just the top 10 products make ${catalogProd.top10SharePct}% of total sales.`}
                />
              )}
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {catalogProd && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-2.5">
                  {(() => {
                    const mangaPct =
                      catalogProd.mangaTotal > 0
                        ? Math.round((catalogProd.mangaSelling / catalogProd.mangaTotal) * 100)
                        : 0;
                    const merchPct =
                      catalogProd.merchTotal > 0
                        ? Number(((catalogProd.merchSelling / catalogProd.merchTotal) * 100).toFixed(1))
                        : 0;
                    return (
                      <>
                        <div>
                          <div className="flex justify-between mb-1 font-medium">
                            <span>Manga Catalog Active</span>
                            <span className="font-mono">
                              {catalogProd.mangaSelling}/{catalogProd.mangaTotal} (
                              <span className={levelNumText(mangaPct >= 50 ? "good" : "watch")}>
                                {mangaPct}
                              </span>
                              %)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full ${mangaPct >= 50 ? "bg-emerald-500" : "bg-amber-500"}`}
                              style={{ width: `${Math.max(3, mangaPct)}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between mb-1 font-medium">
                            <span>Merch Catalog Active</span>
                            <span className="font-mono">
                              {catalogProd.merchSelling}/{catalogProd.merchTotal} (
                              <span className={levelNumText(merchPct >= 25 ? "good" : "bad")}>
                                {merchPct}
                              </span>
                              %)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full ${merchPct >= 25 ? "bg-emerald-500" : "bg-rose-500"}`}
                              style={{ width: `${Math.max(3, Math.round(merchPct))}%` }}
                            />
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
              <div className="space-y-2">
                {(catalogProd?.topItems ?? []).slice(0, 4).map((item, idx) => (
                  <div
                    key={`${item.orgSlug}-${item.name}`}
                    className="flex items-center justify-between border-b last:border-0 pb-1.5"
                  >
                    <span className="truncate font-medium">
                      #{idx + 1} {item.name}{" "}
                      <span className="text-[10px] text-muted-foreground uppercase">
                        ({item.orgSlug})
                      </span>
                    </span>
                    <span className="font-mono font-semibold shrink-0 ml-2">
                      {money(item.revenueUsd)} ({item.unitsSold.toLocaleString()} units sold)
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 1E: Monthly Profit Exceptions + Cross-Company IP Flywheel */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <Card className={`xl:col-span-7 ${levelBorder(monthlyVerdict.level)}`}>
            <CardHeader className="pb-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Which Months Had Delays, Returns, or Losses?
                  </CardTitle>
                  <CardDescription>
                    Combined monthly P&amp;L and fulfillment exception ledger
                  </CardDescription>
                </div>
                <Link href="/reports">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                    Export <ArrowUpRight className="h-3.5 w-3.5" />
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
                      <th className="py-2 pr-3">Cancel &amp; Return %</th>
                      <th className="py-2 pr-3">OpEx &amp; Refunds</th>
                      <th className="py-2 pr-3 text-right">Profit Kept</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentMonthlyOps.map((m) => {
                      const cLevel: VerdictLevel =
                        m.cancelReturnPct >= 15
                          ? "bad"
                          : m.cancelReturnPct >= 8
                            ? "watch"
                            : "good";
                      return (
                        <tr key={m.month} className="border-b last:border-0">
                          <td className="py-2 pr-3 font-mono font-medium">
                            {m.month}
                          </td>
                          <td className="py-2 pr-3">{m.orders.toLocaleString()}</td>
                          <td className="py-2 pr-3 font-mono">
                            <span className={`font-semibold ${levelNumText(cLevel)}`}>
                              {m.cancelReturnPct.toFixed(1)}
                            </span>
                            %
                          </td>
                          <td className="py-2 pr-3 text-muted-foreground">
                            {money(m.opExAndReturnsUsd)}
                          </td>
                          <td className="py-2 pr-3 text-right font-semibold">
                            <ColoredCurrency
                              formatted={money(m.netProfitUsd)}
                              level={m.netProfitUsd < 0 ? "bad" : "good"}
                            />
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className={`xl:col-span-5 ${levelBorder(ipFlywheelVerdict.level)}`}>
            <CardHeader className="pb-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Cross-Company IP Flywheel (Manga ↔ Anime ↔ Merch)
                  </CardTitle>
                  <CardDescription>
                    Automatically matches series names across Manga, Anime, and Merch to spot unmonetized tie-ins
                  </CardDescription>
                </div>
                <Link href="/insights">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                    Full Matrix <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
              <AnalyticsVerdict {...ipFlywheelVerdict} />
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(intel?.franchiseCoverage ?? []).slice(0, 5).map((row) => (
                <div
                  key={row.franchise}
                  className="rounded-lg border p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                          row.originType === "shared"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {row.originType === "shared"
                          ? "Shared IP"
                          : row.originType === "manga_orig"
                            ? "Manga Orig"
                            : row.originType === "anime_orig"
                              ? "Anime Series"
                              : "Licensed Merch"}
                      </span>
                      <span className="font-semibold truncate">
                        {row.franchise}
                      </span>
                    </div>
                    <span className="font-mono font-semibold shrink-0">
                      <ColoredCurrency
                        formatted={money(row.merchRevenueUsd)}
                        level={row.merchRevenueUsd > 0 ? "good" : "watch"}
                      />{" "}
                      Merch Sales
                    </span>
                  </div>
                  <div className="flex gap-3 text-muted-foreground">
                    <span>
                      Manga Follows:{" "}
                      <strong className={row.mangaFollows > 0 ? levelNumText("good") : ""}>
                        {row.mangaFollows.toLocaleString()}
                      </strong>
                    </span>
                    <span>
                      Anime:{" "}
                      {row.animeEpisodes > 0 ? (
                        <>
                          <strong className={levelNumText("good")}>{row.animeEpisodes}</strong>{" "}
                          eps (<strong className={levelNumText("good")}>{row.animeRating.toFixed(1)}</strong>/10)
                        </>
                      ) : (
                        "0 eps"
                      )}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] rounded px-2 py-0.5 ${
                      row.originType === "shared"
                        ? "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10"
                        : "text-amber-700 dark:text-amber-300 bg-amber-500/10"
                    }`}
                  >
                    {row.gapNote}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* 1F: Read-Only Suggested Owner Advice + Warehouse Archive & Data Provenance */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card
            className={`lg:col-span-7 ${levelBorder(
              shownSuggestions.some((d) => d.id === "live-merch-cancellations")
                ? "bad"
                : shownSuggestions.length > 0
                  ? "watch"
                  : "good",
            )}`}
          >
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    Suggested Actions for Department Teams
                  </CardTitle>
                  <CardDescription>
                    Read-only strategic advice for your division admins (never alters department DBs automatically)
                  </CardDescription>
                </div>
                <Link href="/insights">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                    All Advice <ArrowUpRight className="h-3.5 w-3.5" />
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
                  className="rounded-lg border p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none mr-2 ${
                          d.id === "live-merch-cancellations"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {d.id === "live-merch-cancellations"
                          ? "Urgent Advice"
                          : "Growth Idea"}
                      </span>
                      <span className="text-[11px] text-muted-foreground capitalize">
                        Target: {d.targetOrgSlug} team
                      </span>
                      <p className="font-semibold text-sm mt-1">{d.title}</p>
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
                </div>
              ))}
            </CardContent>
          </Card>

          <Card
            className={`lg:col-span-5 ${levelBorder(
              (provenance?.archivedVersionsTotal ?? 0) > 0 ? "good" : "watch",
            )}`}
          >
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4 text-emerald-500" />
                    Warehouse Backup &amp; Data Provenance
                  </CardTitle>
                  <CardDescription>
                    Permanent snapshot history plus Organic vs. Seeded simulation data audit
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
                  <div className={`text-lg font-bold mt-0.5 ${levelNumText((provenance?.archivedVersionsTotal ?? 0) > 0 ? "good" : "watch")}`}>
                    {(provenance?.archivedVersionsTotal ?? 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    across Bronze dept tables
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">Price History Diffs</div>
                  <div className="text-lg font-bold mt-0.5">
                    {(provenance?.priceChangesCount ?? 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    logged price changes
                  </div>
                </div>
              </div>
              {provenance && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                  <strong>Data Provenance Audit:</strong>{" "}
                  <span className={levelNumText("good")}>
                    {provenance.organicItemsCount.toLocaleString()}
                  </span>{" "}
                  live organic items vs.{" "}
                  <span className={levelNumText("watch")}>
                    {provenance.simulatedItemsCount.toLocaleString()}
                  </span>{" "}
                  seeded simulation items (
                  <span className={`font-semibold ${levelNumText("watch")}`}>
                    {provenance.simulatedSharePct}
                  </span>
                  % of total transaction volume).
                </div>
              )}
              <div className="text-[11px] text-muted-foreground">
                Last Sync:{" "}
                {intel?.syncDigest.latestRunAt
                  ? new Date(intel.syncDigest.latestRunAt).toLocaleString()
                  : "Pending warehouse run"}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Department-Level Operational Monitors */}
      <section className="rounded-xl border bg-card/60 p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-3">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Department Operational Monitors
            </h2>
            <p className="text-xs text-muted-foreground">
              Detailed operational metrics per division — switch tabs to inspect each organization.
            </p>
          </div>

          <div className="inline-flex rounded-lg border bg-background p-1 text-xs shrink-0">
            {(
              [
                ["merchandise", "ORG-C Merchandise", "bg-emerald-600 text-white"],
                ["manga", "ORG-A Manga & LN", "bg-amber-600 text-white"],
                ["anime", "ORG-B Anime", "bg-indigo-600 text-white"],
              ] as [DeptTab, string, string][]
            ).map(([slug, label, activeCls]) => (
              <button
                key={slug}
                type="button"
                onClick={() => setDeptTab(slug)}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  deptTab === slug
                    ? activeCls
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {deptTab === "merchandise" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card
              className={`lg:col-span-5 ${levelBorder(
                topMerchFranchise && topMerchFranchise.sharePct >= 60
                  ? "bad"
                  : "good",
              )}`}
            >
              <CardHeader className="pb-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">
                      Merchandise Title Dependence
                    </CardTitle>
                    <CardDescription>
                      Concentration within Merchandise catalog sales
                    </CardDescription>
                  </div>
                  <Link href="/orgs/merchandise">
                    <Button variant="ghost" size="sm" className="h-7 text-xs">
                      Full Unit →
                    </Button>
                  </Link>
                </div>
                {topMerchFranchise && (
                  <AnalyticsVerdict
                    level={topMerchFranchise.sharePct >= 60 ? "bad" : "good"}
                    headline={`${topMerchFranchise.label} makes ${topMerchFranchise.sharePct}% of Merch sales`}
                    detail={
                      topMerchFranchise.sharePct >= 60
                        ? "Merchandise revenue is heavily concentrated inside a single licensed series — a drop in demand here hurts the whole unit."
                        : "Healthy diversification — your #1 seller stays below the 60% single-brand risk mark alongside strong runner-up series."
                    }
                  />
                )}
              </CardHeader>
              <CardContent>
                <DonutPieChartSvg
                  slices={(intel?.merchFranchisesPie ?? []).map((f) => ({
                    label: f.label,
                    value: f.valueUsd,
                    sharePct: f.sharePct,
                    level: f.sharePct >= 60 ? "bad" : "good",
                  }))}
                  centerLabel="Merch Sales"
                  centerValue={money(
                    (intel?.merchFranchisesPie ?? []).reduce(
                      (s, f) => s + f.valueUsd,
                      0,
                    ),
                  )}
                  valueFormatter={money}
                  itemHeading="Series / Franchise"
                  amountHeading="Merch Sales"
                />
              </CardContent>
            </Card>

            <Card
              className={`lg:col-span-7 ${levelBorder(
                supply && supply.activePoSuppliers <= 1 ? "bad" : "good",
              )}`}
            >
              <CardHeader className="pb-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">
                      Merchandise Supply Chain, Speed &amp; Size Stock
                    </CardTitle>
                    <CardDescription>
                      Shipping lead times, vendor coverage, and size-level stock tracking
                    </CardDescription>
                  </div>
                  <Link href="/inventory">
                    <Button variant="ghost" size="sm" className="h-7 text-xs">
                      Inventory →
                    </Button>
                  </Link>
                </div>
                {supply && (
                  <AnalyticsVerdict
                    level={supply.activePoSuppliers <= 1 ? "bad" : "good"}
                    headline={`Only ${supply.activePoSuppliers} of ${supply.totalRegisteredSuppliers} vendors active • ${supply.trackedVariantProducts}/${supply.totalMerchProducts} products track size counts`}
                    detail={
                      supply.avgDeliveryWaitDays !== null
                        ? `Orders take ${supply.avgDeliveryWaitDays.toFixed(1)} days to arrive (${supply.avgTransitDays?.toFixed(1) ?? "—"}d shipping), and supplier restocks take ${supply.avgSupplierLeadDays?.toFixed(1) ?? "—"}d (${supply.onTimePoPct ?? 100}% on time).`
                        : `Supplier restocks take ${supply.avgSupplierLeadDays?.toFixed(1) ?? "—"}d (${supply.onTimePoPct ?? 100}% on time). Carrier shipment tracking is currently empty in Merchandise DB (0 rows logged).`
                    }
                  />
                )}
              </CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border p-3">
                  <div className="text-muted-foreground">Customer Delivery Wait</div>
                  <div className="text-lg font-bold mt-0.5">
                    {supply?.avgDeliveryWaitDays !== null && supply?.avgDeliveryWaitDays !== undefined ? (
                      <>
                        <span
                          className={levelNumText(
                            supply.avgDeliveryWaitDays >= 12
                              ? "bad"
                              : supply.avgDeliveryWaitDays >= 9
                                ? "watch"
                                : "good",
                          )}
                        >
                          {supply.avgDeliveryWaitDays.toFixed(1)}
                        </span>{" "}
                        days
                      </>
                    ) : (
                      <span className={levelNumText("watch")}>No carrier logs</span>
                    )}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-muted-foreground">Supplier Restock Lead</div>
                  <div className="text-lg font-bold mt-0.5">
                    {supply?.avgSupplierLeadDays !== null && supply?.avgSupplierLeadDays !== undefined ? (
                      <>
                        <span
                          className={levelNumText(
                            supply.avgSupplierLeadDays >= 14 ? "watch" : "good",
                          )}
                        >
                          {supply.avgSupplierLeadDays.toFixed(1)}
                        </span>{" "}
                        days
                      </>
                    ) : (
                      "No POs"
                    )}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-muted-foreground">Items w/ Size Stock</div>
                  <div className="text-lg font-bold mt-0.5">
                    <span
                      className={levelNumText(
                        (supply?.trackedVariantProducts ?? 0) <
                          (supply?.totalMerchProducts ?? 1)
                          ? "watch"
                          : "good",
                      )}
                    >
                      {supply?.trackedVariantProducts ?? 0}
                    </span>{" "}
                    of {supply?.totalMerchProducts ?? 0} SKUs
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-muted-foreground">Logged Merch Returns</div>
                  <div className="text-lg font-bold mt-0.5">
                    {(() => {
                      const retCnt = (snapshot.ops?.returnsRefunds ?? []).filter(
                        (r) => r.orgSlug === "merchandise",
                      ).length;
                      return (
                        <>
                          <span className={levelNumText(retCnt > 0 ? "bad" : "good")}>
                            {retCnt.toLocaleString()}
                          </span>{" "}
                          cases
                        </>
                      );
                    })()}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {deptTab === "manga" && (
          <>
          <AnalyticsVerdict {...mangaVerdict} />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className={`lg:col-span-6 ${levelBorder(mangaVerdict.level)}`}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">
                      Manga Operating Expenses &amp; Print vs Digital Split
                    </CardTitle>
                    <CardDescription>
                      Cost categories tracked internally by Manga &amp; Light Novel
                    </CardDescription>
                  </div>
                  <Link href="/orgs/manga">
                    <Button variant="ghost" size="sm" className="h-7 text-xs">
                      Full Unit →
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border p-2.5">
                    <div className="text-muted-foreground">Print Sales</div>
                    <div className="text-base font-bold mt-0.5">
                      {money(audience?.mangaPrintRevUsd ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border p-2.5">
                    <div className="text-muted-foreground">Digital Sales</div>
                    <div className="text-base font-bold mt-0.5">
                      <ColoredCurrency
                        formatted={money(audience?.mangaDigitalRevUsd ?? 0)}
                        level={(audience?.mangaDigitalRevUsd ?? 0) > 0 ? "good" : "watch"}
                      />
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-medium uppercase text-muted-foreground pt-1">
                  Operating Expenses by Category
                </div>
                {(audience?.opExBreakdown ?? []).map((row) => {
                  const opExTotal = Math.max(
                    (audience?.opExBreakdown ?? []).reduce((s, r) => s + r.amountUsd, 0),
                    0.01,
                  );
                  const pct = ((row.amountUsd / opExTotal) * 100).toFixed(1);
                  return (
                    <div
                      key={row.category}
                      className="flex justify-between border-b last:border-0 pb-1.5"
                    >
                      <span>{row.category}</span>
                      <span className="font-mono font-semibold">
                        {money(row.amountUsd)}{" "}
                        <span className="text-[11px] font-normal text-muted-foreground">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card
              className={`lg:col-span-6 ${levelBorder(
                physicalAlerts.filter((a) => a.orgSlug === "manga").length > 0
                  ? "bad"
                  : "good",
              )}`}
            >
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-500" />
                  Physical Print Items Low in Stock
                </CardTitle>
                <CardDescription>
                  Manga physical volumes running below minimum stock (digital editions excluded)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {physicalAlerts
                  .filter((a) => a.orgSlug === "manga")
                  .slice(0, 6)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between border-b last:border-0 pb-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{item.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {item.detail}
                        </div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold select-none ${
                          item.stock === 0
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {item.stock} copies left
                      </span>
                    </div>
                  ))}
                {physicalAlerts.filter((a) => a.orgSlug === "manga").length ===
                  0 && (
                  <p className="text-emerald-600 dark:text-emerald-400">
                    All print Manga items are safely stocked.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
          </>
        )}

        {deptTab === "anime" && (
          <Card className={levelBorder(animeVerdict.level)}>
            <CardHeader className="pb-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Anime Streaming Cohorts &amp; Manual Receipts
                  </CardTitle>
                  <CardDescription>
                    Internal subscription status and catalog rating depth
                  </CardDescription>
                </div>
                <Link href="/orgs/anime">
                  <Button variant="ghost" size="sm" className="h-7 text-xs">
                    Open Anime Unit →
                  </Button>
                </Link>
              </div>
              <AnalyticsVerdict {...animeVerdict} />
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div className="rounded-lg border p-3">
                <div className="text-muted-foreground">Paid Subscribers</div>
                <div className="text-lg font-bold mt-0.5">
                  <span className={levelNumText(animePaidPct >= 50 ? "good" : "watch")}>
                    {audience?.animePaidSubs ?? 0}
                  </span>{" "}
                  of {audience?.animeTotalSubs ?? 0} subs
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-muted-foreground">Approved Receipt Revenue</div>
                <div className="text-lg font-bold mt-0.5">
                  <ColoredCurrency
                    formatted={money(audience?.animeApprovedPayUsd ?? 0)}
                    level={(audience?.animeApprovedPayUsd ?? 0) > 0 ? "good" : "watch"}
                  />
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-muted-foreground">Pending Payment Slips</div>
                <div className="text-lg font-bold mt-0.5">
                  <span
                    className={levelNumText(
                      (audience?.animePendingPayCount ?? 0) > 0 ? "watch" : "good",
                    )}
                  >
                    {audience?.animePendingPayCount ?? 0}
                  </span>{" "}
                  awaiting review
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-muted-foreground">Streaming Titles Listed</div>
                <div className="text-lg font-bold mt-0.5">
                  {snapshot.products
                    .filter((p) => p.orgSlug === "anime")
                    .length.toLocaleString()}{" "}
                  series
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
