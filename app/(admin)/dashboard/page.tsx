"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import {
  BarChartSvg,
  ForecastLineChartSvg,
  HorizontalRankBarSvg,
  StackedShareBar,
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
import {
  computePeriodGrowthPct,
  filterTransactionsByTimeframe,
  isRealizedTransaction,
  summarizeGalaxyFacts,
  TimeframeKey,
} from "@/lib/dw/olap";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Database,
  DollarSign,
  Layers,
  Package,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const TIMEFRAME_OPTIONS: { id: TimeframeKey; label: string }[] = [
  { id: "all", label: "All Time" },
  { id: "ytd", label: "2026 YTD" },
  { id: "90d", label: "Last 90 Days" },
  { id: "30d", label: "Last 30 Days" },
];

export default function AdminDashboardPage() {
  const { snapshot, money } = useWorkspace();
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");

  const scopedTxs = useMemo(
    () => filterTransactionsByTimeframe(snapshot.transactions, timeframe),
    [snapshot.transactions, timeframe],
  );

  const summary = useMemo(
    () =>
      summarizeGalaxyFacts(
        scopedTxs,
        snapshot.engagementFacts,
        snapshot.subscriptionFacts,
      ),
    [scopedTxs, snapshot.engagementFacts, snapshot.subscriptionFacts],
  );

  const growthPct = useMemo(
    () => computePeriodGrowthPct(snapshot.transactions, timeframe),
    [snapshot.transactions, timeframe],
  );

  const merchProducts = snapshot.products.filter(
    (p) => p.orgSlug === "merchandise",
  );
  const merchStockValue = merchProducts.reduce(
    (s, p) => s + p.priceUsd * p.stockQty,
    0,
  );
  const lowStockItems = snapshot.products.filter(
    (p) => p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold,
  );
  const merchVariantOutOfStock = snapshot.variants.filter(
    (v) => v.orgSlug === "merchandise" && v.stock <= 0,
  ).length;

  const revenueByOrg = useMemo(
    () =>
      snapshot.organizations.map((org) => {
        const value =
          org.slug === "anime"
            ? snapshot.subscriptionFacts
                .filter((f) => f.orgSlug === "anime")
                .reduce((s, f) => s + f.mrrUsd, 0)
            : scopedTxs
                .filter(
                  (t) => t.orgSlug === org.slug && isRealizedTransaction(t),
                )
                .reduce((s, t) => s + t.totalAmountUsd, 0);
        return {
          slug: org.slug,
          label: org.code,
          subLabel: org.name.split(" ")[0],
          value: Number(value.toFixed(2)),
        };
      }),
    [snapshot.organizations, snapshot.subscriptionFacts, scopedTxs],
  );

  const topSeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of scopedTxs) {
      if (tx.orgSlug === "anime" || !isRealizedTransaction(tx)) continue;
      const key = tx.titleName || "Original IP";
      map.set(key, (map.get(key) ?? 0) + tx.totalAmountUsd);
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [scopedTxs]);

  const orderHealth = useMemo(() => {
    let realized = 0;
    let pending = 0;
    let cancelled = 0;
    for (const tx of scopedTxs) {
      if (!isRealizedTransaction(tx)) {
        cancelled += 1;
      } else if (tx.txStatus === "processing" || tx.paymentStatus === "pending") {
        pending += 1;
      } else {
        realized += 1;
      }
    }
    return { realized, pending, cancelled };
  }, [scopedTxs]);

  const pendingDecisions = snapshot.decisions.filter(
    (d) => d.status === "pending",
  );

  return (
    <div className="space-y-6">
      {/* Header + Timeframe Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Company Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Realized revenue, subscriber health, inventory risk, and catalog reach for{" "}
            {snapshot.settings.companyName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border p-0.5 text-xs bg-card">
            {TIMEFRAME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setTimeframe(opt.id)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  timeframe === opt.id
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Link href="/olap">
            <Button variant="outline" size="sm">
              Sales Breakdown
            </Button>
          </Link>
          <Link href="/reports">
            <Button size="sm">View Reports</Button>
          </Link>
        </div>
      </div>

      {/* 4 Executive Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Realized Revenue</CardDescription>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">
                {money(summary.combinedRevenueUsd)}
              </span>
              {growthPct !== null && (
                <Badge
                  variant={growthPct >= 0 ? "default" : "secondary"}
                  className="text-[10px] gap-0.5"
                >
                  {growthPct >= 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {growthPct >= 0 ? `+${growthPct}%` : `${growthPct}%`}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Store sales {money(summary.storeSalesRevUsd)} + Anime MRR{" "}
              {money(summary.subMrrUsd)}
              {summary.grossMarginPct !== null
                ? ` • ${summary.grossMarginPct}% Manga margin`
                : ""}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Anime Subscribers</CardDescription>
            <Users className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.activeSubs.toLocaleString()} Active
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.paidActiveSubs} paid plan{summary.paidActiveSubs === 1 ? "" : "s"} •{" "}
              {summary.pendingAnimePaymentsCount > 0 ? (
                <Link
                  href="/orgs/anime"
                  className="text-amber-600 dark:text-amber-400 font-medium hover:underline"
                >
                  {summary.pendingAnimePaymentsCount} payment awaiting review
                </Link>
              ) : (
                `${money(summary.animeApprovedPayUsd)} collected`
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Audience &amp; Catalog Reach</CardDescription>
            <Activity className="h-4 w-4 text-violet-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.totalFollowsAndFavorites.toLocaleString()} Follows
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.totalEpisodesOrChapters.toLocaleString()} chapters &amp; episodes •{" "}
              Avg {summary.avgRating}/10 rating
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Order Health &amp; Stock Risk</CardDescription>
            <Boxes className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{money(merchStockValue)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                {merchVariantOutOfStock} size stockouts
              </span>{" "}
              • {summary.cancelledCount.toLocaleString()} cancelled items
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Mix + Order Fulfillment Health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Revenue Mix Across Businesses</CardTitle>
            <CardDescription>
              Share of realized revenue across Manga, Anime MRR, and Merchandise
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StackedShareBar
              valueFormatter={(v) => money(v)}
              segments={[
                {
                  label: "Manga & LN",
                  value:
                    revenueByOrg.find((r) => r.slug === "manga")?.value ?? 0,
                  colorClass: "bg-amber-500",
                },
                {
                  label: "Anime (MRR)",
                  value:
                    revenueByOrg.find((r) => r.slug === "anime")?.value ?? 0,
                  colorClass: "bg-indigo-500",
                },
                {
                  label: "Merchandise",
                  value:
                    revenueByOrg.find((r) => r.slug === "merchandise")?.value ??
                    0,
                  colorClass: "bg-emerald-500",
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Order Fulfillment Health</CardTitle>
            <CardDescription>
              Completed/shipped items vs pending review vs cancelled/rejected
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StackedShareBar
              segments={[
                {
                  label: "Fulfilled / Paid",
                  value: orderHealth.realized,
                  colorClass: "bg-emerald-500",
                },
                {
                  label: "Pending",
                  value: orderHealth.pending,
                  colorClass: "bg-amber-500",
                },
                {
                  label: "Cancelled / Rejected",
                  value: orderHealth.cancelled,
                  colorClass: "bg-rose-500",
                },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      {/* Business Units */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Your Business Units</CardTitle>
              <CardDescription>
                Live performance across Manga &amp; Light Novel, Anime Streaming, and Merchandise.
              </CardDescription>
            </div>
            <Link href="/orgs">
              <Button variant="ghost" size="sm" className="gap-1 text-xs">
                Connection Settings <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {snapshot.organizations.map((org) => {
              const orgProducts = snapshot.products.filter(
                (p) => p.orgSlug === org.slug,
              );
              const orgMetricValue =
                revenueByOrg.find((r) => r.slug === org.slug)?.value ?? 0;
              const isLive = org.connector.hasKey;

              return (
                <Link
                  key={org.id}
                  href={`/orgs/${org.slug}`}
                  className="group rounded-lg border p-4 hover:border-primary/60 transition-colors bg-card flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {org.code}
                      </Badge>
                      <Badge
                        variant={isLive ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {isLive ? "Connected" : "Needs Setup"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 font-semibold group-hover:text-primary">
                      {org.slug === "manga" ? (
                        <Layers className="h-4 w-4 text-amber-500" />
                      ) : org.slug === "anime" ? (
                        <Activity className="h-4 w-4 text-indigo-500" />
                      ) : (
                        <Package className="h-4 w-4 text-emerald-500" />
                      )}
                      {org.name}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {org.description}
                    </p>
                  </div>
                  <div className="pt-2 border-t flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {org.slug === "anime"
                        ? `${summary.activeSubs} active subscribers`
                        : `${orgProducts.length.toLocaleString()} catalog items`}
                    </span>
                    <span className="font-semibold">
                      {money(orgMetricValue)}
                      {org.slug === "anime" ? "/mo" : ""}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Charts Row: Unit Comparison + Top Series + Forecast */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Revenue by Business Unit
            </CardTitle>
            <CardDescription>
              Realized store sales &amp; Anime monthly recurring revenue
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarChartSvg
              data={revenueByOrg}
              valueFormatter={(v) => money(v)}
              barColorClass="fill-emerald-500"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Performing Series</CardTitle>
            <CardDescription>
              Highest realized store sales by IP / Series
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HorizontalRankBarSvg
              data={topSeries}
              valueFormatter={(v) => money(v)}
              barColorClass="bg-amber-500"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              3-Month Revenue Outlook
            </CardTitle>
            <CardDescription>
              Projected trajectory from recent monthly realized revenue
            </CardDescription>
          </CardHeader>
          <CardContent>
            {snapshot.mining.forecast.length === 0 ? (
              <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                No revenue transactions or subscriptions available yet to project a trend.
              </div>
            ) : (
              <ForecastLineChartSvg
                points={snapshot.mining.forecast}
                valueFormatter={(v) => money(v)}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recommended Actions + Data Health & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                Recommended Actions
              </CardTitle>
              <CardDescription>
                {pendingDecisions.length} pending action
                {pendingDecisions.length === 1 ? "" : "s"} detected from live data
              </CardDescription>
            </div>
            <Link href="/insights">
              <Button variant="outline" size="sm">
                Review All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.decisions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No open recommendations right now.
              </p>
            ) : (
              snapshot.decisions.slice(0, 3).map((dec) => (
                <div
                  key={dec.id}
                  className="rounded-lg border p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-medium">{dec.title}</div>
                    <p className="text-xs text-muted-foreground">
                      {dec.recommendationText}
                    </p>
                  </div>
                  <Badge
                    variant={
                      dec.status === "approved"
                        ? "default"
                        : dec.status === "pending"
                          ? "secondary"
                          : "outline"
                    }
                    className="shrink-0 capitalize"
                  >
                    {dec.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-500" />
                Data Health &amp; Low-Stock Alerts
              </CardTitle>
              <CardDescription>
                Latest sync summary and items running low in inventory
              </CardDescription>
            </div>
            <Link href="/warehouse">
              <Button variant="outline" size="sm">
                System Health
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.etlRuns[0] && (
              <div className="rounded-lg border p-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>
                    Last Sync:{" "}
                    <strong>
                      {snapshot.etlRuns[0].recordsLoaded.toLocaleString()} items
                    </strong>{" "}
                    updated (
                    {snapshot.products
                      .filter((p) => p.source === "live_supabase")
                      .length.toLocaleString()}{" "}
                    live catalog items)
                  </span>
                </div>
                <Badge variant="outline">
                  {snapshot.etlRuns[0].qualityScore}% Health
                </Badge>
              </div>
            )}

            {lowStockItems.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="rounded-lg border p-2.5 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span className="truncate font-medium">{item.name}</span>
                </div>
                <span className="text-amber-600 dark:text-amber-400 font-semibold shrink-0 ml-2">
                  {item.stockQty} left
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
