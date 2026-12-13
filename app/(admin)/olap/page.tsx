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
import {
  computeEngagementOlapPivot,
  computeOlapPivot,
  computeSubscriptionOlapPivot,
  EngOlapMeasure,
  EngOlapRowDim,
  OlapColDim,
  OlapMeasure,
  OlapRowDim,
  SubOlapMeasure,
  SubOlapRowDim,
  TimeframeKey,
} from "@/lib/dw/olap";
import { Activity, Download, Layers, Tv } from "lucide-react";
import { useMemo, useState } from "react";

type ExplorerMode = "store_sales" | "anime_subs" | "engagement";

export default function OlapExplorerPage() {
  const { snapshot, money } = useWorkspace();

  const [mode, setMode] = useState<ExplorerMode>("store_sales");

  // Store Sales controls (Manga & Merchandise)
  const [rowDim, setRowDim] = useState<OlapRowDim>("organization");
  const [colDim, setColDim] = useState<OlapColDim>("quarter");
  const [measure, setMeasure] = useState<OlapMeasure>("revenue_usd");
  const [orgFilter, setOrgFilter] = useState("all");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [quarterFilter, setQuarterFilter] = useState("all");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");
  const [includeCancelled, setIncludeCancelled] = useState(false);

  // Anime Subscriptions & Payments controls
  const [subMode, setSubMode] = useState<"plans" | "payments">("plans");
  const [subRowDim, setSubRowDim] = useState<SubOlapRowDim>("plan");
  const [subMeasure, setSubMeasure] = useState<SubOlapMeasure>("active_subs");

  // Catalog & Audience Engagement controls
  const [engRowDim, setEngRowDim] = useState<EngOlapRowDim>("organization");
  const [engMeasure, setEngMeasure] =
    useState<EngOlapMeasure>("follows_favorites");
  const [engOrgFilter, setEngOrgFilter] = useState("all");

  const uniqueSeries = useMemo(
    () =>
      Array.from(
        new Set(
          snapshot.transactions
            .filter((t) => t.orgSlug !== "anime")
            .map((t) => t.titleName)
            .filter(Boolean),
        ),
      ).sort(),
    [snapshot.transactions],
  );

  const storePivot = useMemo(
    () =>
      computeOlapPivot(
        snapshot.transactions,
        snapshot.products,
        rowDim,
        colDim,
        measure,
        {
          orgSlug: orgFilter,
          series: seriesFilter,
          quarter: quarterFilter,
          timeframe,
          includeCancelled,
          excludeAnime: true,
        },
      ),
    [
      snapshot.transactions,
      snapshot.products,
      rowDim,
      colDim,
      measure,
      orgFilter,
      seriesFilter,
      quarterFilter,
      timeframe,
      includeCancelled,
    ],
  );

  const subPivot = useMemo(
    () =>
      computeSubscriptionOlapPivot(
        snapshot.transactions,
        snapshot.subscriptionFacts,
        subMode,
        subRowDim,
        subMeasure,
      ),
    [
      snapshot.transactions,
      snapshot.subscriptionFacts,
      subMode,
      subRowDim,
      subMeasure,
    ],
  );

  const engPivot = useMemo(
    () =>
      computeEngagementOlapPivot(
        snapshot.engagementFacts,
        engRowDim,
        engMeasure,
        engOrgFilter,
      ),
    [snapshot.engagementFacts, engRowDim, engMeasure, engOrgFilter],
  );

  const activePivot =
    mode === "store_sales"
      ? storePivot
      : mode === "anime_subs"
        ? subPivot
        : engPivot;

  const formatCell = (val: number) => {
    if (mode === "store_sales") {
      if (measure === "revenue_usd" || measure === "avg_order_usd") {
        return money(val);
      }
      return val.toLocaleString();
    }
    if (mode === "anime_subs") {
      if (subMeasure === "mrr_usd" || subMeasure === "payment_amount_usd") {
        return money(val);
      }
      return val.toLocaleString();
    }
    if (engMeasure === "avg_rating") {
      return `${val.toFixed(2)} / 10`;
    }
    return val.toLocaleString();
  };

  const exportPivotCsv = () => {
    const header = [
      mode === "store_sales" ? rowDim : mode === "anime_subs" ? subRowDim : engRowDim,
      ...activePivot.cols,
      "Total",
    ];
    const rows = activePivot.rows.map((r) => [
      r,
      ...activePivot.cols.map((c) => activePivot.matrix[r]?.[c] ?? 0),
      activePivot.rowTotals[r] ?? 0,
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `loxada-${mode}-breakdown.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Sales &amp; Performance Breakdown
          </h1>
          <p className="text-sm text-muted-foreground">
            Explore retail orders (Manga &amp; Merchandise), streaming subscriptions (Anime), and audience engagement in their own native metrics.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={exportPivotCsv}
          className="gap-1.5"
        >
          <Download className="h-4 w-4" /> Download CSV
        </Button>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={mode === "store_sales" ? "default" : "outline"}
          onClick={() => setMode("store_sales")}
          className="gap-1.5"
        >
          <Layers className="h-3.5 w-3.5" />
          Store Sales (Manga &amp; Merch)
        </Button>
        <Button
          size="sm"
          variant={mode === "anime_subs" ? "default" : "outline"}
          onClick={() => setMode("anime_subs")}
          className="gap-1.5"
        >
          <Tv className="h-3.5 w-3.5" />
          Subscriptions &amp; Payments (Anime)
        </Button>
        <Button
          size="sm"
          variant={mode === "engagement" ? "default" : "outline"}
          onClick={() => setMode("engagement")}
          className="gap-1.5"
        >
          <Activity className="h-3.5 w-3.5" />
          Catalog &amp; Audience Engagement
        </Button>
      </div>

      {/* Controls */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {mode === "store_sales"
              ? "Retail Store Breakdown & Filters"
              : mode === "anime_subs"
                ? "Anime Streaming Plans & Payment Breakdown"
                : "Catalog Content & Engagement Breakdown"}
          </CardTitle>
          <CardDescription>
            Analyzing {activePivot.cellCount.toLocaleString()} live records.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {mode === "store_sales" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Group Rows By
                  </label>
                  <select
                    value={rowDim}
                    onChange={(e) => setRowDim(e.target.value as OlapRowDim)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="organization">Business Unit</option>
                    <option value="series">Series / Title</option>
                    <option value="category">Product Category</option>
                    <option value="payment_method">Payment Method</option>
                    <option value="tx_status">Order Status</option>
                    <option value="year">Year</option>
                    <option value="quarter">Quarter</option>
                    <option value="month">Month</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Compare Across (Columns)
                  </label>
                  <select
                    value={colDim}
                    onChange={(e) => setColDim(e.target.value as OlapColDim)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="quarter">Quarter</option>
                    <option value="month">Month</option>
                    <option value="organization">Business Unit</option>
                    <option value="none">Summary Only (No Split)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Metric
                  </label>
                  <select
                    value={measure}
                    onChange={(e) => setMeasure(e.target.value as OlapMeasure)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="revenue_usd">Total Revenue</option>
                    <option value="units_sold">Units Sold</option>
                    <option value="tx_count">Order Item Count</option>
                    <option value="avg_order_usd">Average Item Revenue</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Filter: Business Unit
                  </label>
                  <select
                    value={orgFilter}
                    onChange={(e) => setOrgFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="all">Manga &amp; Merchandise</option>
                    {snapshot.organizations
                      .filter((o) => o.slug !== "anime")
                      .map((o) => (
                        <option key={o.slug} value={o.slug}>
                          {o.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Filter: Series / Title
                  </label>
                  <select
                    value={seriesFilter}
                    onChange={(e) => setSeriesFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="all">All Series</option>
                    {uniqueSeries.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Filter: Timeframe
                  </label>
                  <select
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value as TimeframeKey)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="all">All Time</option>
                    <option value="ytd">2026 YTD</option>
                    <option value="90d">Last 90 Days</option>
                    <option value="30d">Last 30 Days</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Filter: Quarter
                  </label>
                  <select
                    value={quarterFilter}
                    onChange={(e) => setQuarterFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="all">All Quarters</option>
                    <option value="Q1">Q1</option>
                    <option value="Q2">Q2</option>
                    <option value="Q3">Q3</option>
                    <option value="Q4">Q4</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">Time View:</span>
                  <Button
                    size="sm"
                    variant={rowDim === "year" ? "default" : "outline"}
                    onClick={() => setRowDim("year")}
                  >
                    By Year
                  </Button>
                  <Button
                    size="sm"
                    variant={rowDim === "quarter" ? "default" : "outline"}
                    onClick={() => setRowDim("quarter")}
                  >
                    By Quarter
                  </Button>
                  <Button
                    size="sm"
                    variant={rowDim === "month" ? "default" : "outline"}
                    onClick={() => setRowDim("month")}
                  >
                    By Month
                  </Button>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCancelled}
                    onChange={(e) => setIncludeCancelled(e.target.checked)}
                  />
                  <span>Include cancelled / failed orders</span>
                </label>
              </div>
            </>
          )}

          {mode === "anime_subs" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Dataset View
                </label>
                <select
                  value={subMode}
                  onChange={(e) => {
                    const next = e.target.value as "plans" | "payments";
                    setSubMode(next);
                    if (next === "plans") {
                      setSubRowDim("plan");
                      setSubMeasure("active_subs");
                    } else {
                      setSubRowDim("plan");
                      setSubMeasure("payment_amount_usd");
                    }
                  }}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="plans">Active Subscription Plans</option>
                  <option value="payments">GCash &amp; Payment Requests</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Group Rows By
                </label>
                <select
                  value={subRowDim}
                  disabled={subMode === "plans"}
                  onChange={(e) => setSubRowDim(e.target.value as SubOlapRowDim)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60"
                >
                  <option value="plan">Subscription Tier (Free / Standard / Premium)</option>
                  {subMode === "payments" && (
                    <>
                      <option value="payment_status">Approval Status</option>
                      <option value="payment_method">Payment Method</option>
                      <option value="month">Month</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Metric
                </label>
                <select
                  value={subMeasure}
                  onChange={(e) => setSubMeasure(e.target.value as SubOlapMeasure)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  {subMode === "plans" ? (
                    <>
                      <option value="active_subs">Active Subscribers</option>
                      <option value="total_subs">Total Subscribers</option>
                      <option value="mrr_usd">Monthly Recurring Revenue (MRR)</option>
                    </>
                  ) : (
                    <>
                      <option value="payment_amount_usd">Payment Amount</option>
                      <option value="request_count">Payment Request Count</option>
                    </>
                  )}
                </select>
              </div>
            </div>
          )}

          {mode === "engagement" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Business Unit
                </label>
                <select
                  value={engOrgFilter}
                  onChange={(e) => setEngOrgFilter(e.target.value)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="all">Manga &amp; Anime</option>
                  <option value="manga">Manga &amp; Light Novel</option>
                  <option value="anime">Anime Streaming</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Group Rows By
                </label>
                <select
                  value={engRowDim}
                  onChange={(e) => setEngRowDim(e.target.value as EngOlapRowDim)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="organization">Business Unit</option>
                  <option value="series">Individual Series / Title</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Engagement Metric
                </label>
                <select
                  value={engMeasure}
                  onChange={(e) => setEngMeasure(e.target.value as EngOlapMeasure)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="follows_favorites">Follows &amp; Favorites</option>
                  <option value="episodes_chapters">Chapters &amp; Episodes</option>
                  <option value="avg_rating">Average Rating (out of 10)</option>
                  <option value="views">Reader Views</option>
                </select>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Breakdown Matrix */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Breakdown Summary</CardTitle>
          <Badge variant="outline">
            Total: {formatCell(activePivot.grandTotal)}
          </Badge>
        </CardHeader>
        <CardContent>
          {activePivot.rows.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No records match the selected filters yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2.5 pr-4 capitalize">
                      {mode === "store_sales"
                        ? rowDim.replace(/_/g, " ")
                        : mode === "anime_subs"
                          ? subRowDim.replace(/_/g, " ")
                          : engRowDim}
                    </th>
                    {activePivot.cols.map((c) => (
                      <th key={c} className="py-2.5 px-3 text-right">
                        {c}
                      </th>
                    ))}
                    <th className="py-2.5 pl-3 text-right font-bold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {activePivot.rows.map((r) => (
                    <tr key={r} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium">{r}</td>
                      {activePivot.cols.map((c) => (
                        <td key={c} className="py-2.5 px-3 text-right font-mono">
                          {formatCell(activePivot.matrix[r]?.[c] ?? 0)}
                        </td>
                      ))}
                      <td className="py-2.5 pl-3 text-right font-mono font-bold">
                        {formatCell(activePivot.rowTotals[r] ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t font-bold bg-muted/30">
                    <td className="py-2.5 pr-4">Total</td>
                    {activePivot.cols.map((c) => (
                      <td key={c} className="py-2.5 px-3 text-right font-mono">
                        {formatCell(activePivot.colTotals[c] ?? 0)}
                      </td>
                    ))}
                    <td className="py-2.5 pl-3 text-right font-mono">
                      {formatCell(activePivot.grandTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
