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
import {
  computeEngagementOlapPivot,
  computeOlapPivot,
  computeSubscriptionOlapPivot,
  EngOlapMeasure,
  EngOlapRowDim,
  filterOlapTransactions,
  getOlapDimValue,
  OlapColDim,
  OlapMeasure,
  OlapRowDim,
  SubOlapMeasure,
  SubOlapRowDim,
  TimeframeKey,
} from "@/lib/dw/olap";
import { Activity, Download, Layers, Search, Tv, X } from "lucide-react";
import { useMemo, useState } from "react";

type ExplorerMode = "store_sales" | "anime_subs" | "engagement";

export default function OlapExplorerPage() {
  const { snapshot, money } = useWorkspace();

  const [mode, setMode] = useState<ExplorerMode>("store_sales");

  // Store Sales OLAP controls (Manga & Merchandise)
  const [rowDim, setRowDim] = useState<OlapRowDim>("organization");
  const [colDim, setColDim] = useState<OlapColDim>("quarter");
  const [measure, setMeasure] = useState<OlapMeasure>("revenue_usd");
  const [orgFilter, setOrgFilter] = useState("all");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [quarterFilter, setQuarterFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");
  const [searchFilter, setSearchFilter] = useState("");
  const [sortBy, setSortBy] = useState<"value_desc" | "alpha">("value_desc");
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [visibleRows, setVisibleRows] = useState(50);

  // Cell Drill-Down state
  const [drillCell, setDrillCell] = useState<{
    rowVal: string;
    colVal: string | null;
  } | null>(null);

  // Anime Subscriptions & Payments controls
  const [subMode, setSubMode] = useState<"plans" | "payments">("plans");
  const [subRowDim, setSubRowDim] = useState<SubOlapRowDim>("plan");
  const [subMeasure, setSubMeasure] = useState<SubOlapMeasure>("active_subs");

  // Catalog & Audience Engagement controls
  const [engRowDim, setEngRowDim] = useState<EngOlapRowDim>("organization");
  const [engMeasure, setEngMeasure] =
    useState<EngOlapMeasure>("follows_favorites");
  const [engOrgFilter, setEngOrgFilter] = useState("all");

  const { uniqueSeries, uniqueCategories, uniqueYears, uniqueMonths } =
    useMemo(() => {
      const seriesSet = new Set<string>();
      const catSet = new Set<string>();
      const yearSet = new Set<string>();
      const monthSet = new Set<string>();

      for (const p of snapshot.products) {
        if (p.orgSlug !== "anime" && p.category) catSet.add(p.category);
      }
      for (const t of snapshot.transactions) {
        if (t.orgSlug === "anime") continue;
        if (t.titleName) seriesSet.add(t.titleName);
        const ym = t.txDate.slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(ym)) {
          yearSet.add(ym.slice(0, 4));
          monthSet.add(ym);
        }
      }
      return {
        uniqueSeries: Array.from(seriesSet).sort(),
        uniqueCategories: Array.from(catSet).sort(),
        uniqueYears: Array.from(yearSet).sort().reverse(),
        uniqueMonths: Array.from(monthSet).sort().reverse(),
      };
    }, [snapshot.products, snapshot.transactions]);

  const activeFilters = useMemo(
    () => ({
      orgSlug: orgFilter,
      series: seriesFilter,
      category: categoryFilter,
      year: yearFilter,
      quarter: quarterFilter,
      month: monthFilter,
      timeframe,
      search: searchFilter,
      includeCancelled,
      excludeAnime: true,
      sortBy,
    }),
    [
      orgFilter,
      seriesFilter,
      categoryFilter,
      yearFilter,
      quarterFilter,
      monthFilter,
      timeframe,
      searchFilter,
      includeCancelled,
      sortBy,
    ],
  );

  const storePivot = useMemo(
    () =>
      computeOlapPivot(
        snapshot.transactions,
        snapshot.products,
        rowDim,
        colDim,
        measure,
        activeFilters,
      ),
    [snapshot.transactions, snapshot.products, rowDim, colDim, measure, activeFilters],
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

  const drillTransactions = useMemo(() => {
    if (!drillCell || mode !== "store_sales") return [];
    const productByName = new Map(snapshot.products.map((p) => [p.name, p]));
    const scoped = filterOlapTransactions(
      snapshot.transactions,
      snapshot.products,
      activeFilters,
    );
    return scoped.filter((tx) => {
      const rVal = getOlapDimValue(tx, productByName, rowDim);
      if (rVal !== drillCell.rowVal) return false;
      if (drillCell.colVal !== null && colDim !== "none") {
        const cVal = getOlapDimValue(tx, productByName, colDim);
        if (cVal !== drillCell.colVal) return false;
      }
      return true;
    });
  }, [
    drillCell,
    mode,
    snapshot.transactions,
    snapshot.products,
    activeFilters,
    rowDim,
    colDim,
  ]);

  const applyPreset = (
    preset: "customer_nov2026" | "org_quarter" | "series_org" | "payment_month",
  ) => {
    setMode("store_sales");
    setOrgFilter("all");
    setSeriesFilter("all");
    setCategoryFilter("all");
    setYearFilter("all");
    setQuarterFilter("all");
    setTimeframe("all");
    setSearchFilter("");
    setSortBy("value_desc");
    setDrillCell(null);
    setVisibleRows(50);

    if (preset === "customer_nov2026") {
      setRowDim("customer");
      setColDim("organization");
      setMeasure("revenue_usd");
      setMonthFilter(
        uniqueMonths.includes("2026-11")
          ? "2026-11"
          : uniqueMonths[0] || "all",
      );
    } else if (preset === "org_quarter") {
      setRowDim("organization");
      setColDim("quarter");
      setMeasure("revenue_usd");
      setMonthFilter("all");
    } else if (preset === "series_org") {
      setRowDim("series");
      setColDim("organization");
      setMeasure("revenue_usd");
      setMonthFilter("all");
    } else {
      setRowDim("payment_method");
      setColDim("month");
      setMeasure("tx_count");
      setYearFilter("2026");
      setMonthFilter("all");
    }
  };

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
      `"${r.replace(/"/g, '""')}"`,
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
            OLAP Cube &amp; Sales Breakdown Explorer
          </h1>
          <p className="text-sm text-muted-foreground">
            Slice, dice, roll up, pivot, and click any cell to drill down into
            underlying orders across customers, products, IPs, and exact months.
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

      {/* Mode Switcher + 1-Click Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={mode === "store_sales" ? "default" : "outline"}
            onClick={() => setMode("store_sales")}
            className="gap-1.5"
          >
            <Layers className="h-3.5 w-3.5" />
            Store Sales Cube (Manga &amp; Merch)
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

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Quick Views:</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => applyPreset("customer_nov2026")}
          >
            Customer Spending (Nov 2026)
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => applyPreset("series_org")}
          >
            IP × Business Unit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => applyPreset("payment_month")}
          >
            Payments (2026)
          </Button>
        </div>
      </div>

      {/* Controls */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {mode === "store_sales"
              ? "OLAP Pivot Axes & Multi-Dimensional Slice Filters"
              : mode === "anime_subs"
                ? "Anime Streaming Plans & Payment Breakdown"
                : "Catalog Content & Engagement Breakdown"}
          </CardTitle>
          <CardDescription>
            Analyzing {activePivot.cellCount.toLocaleString()} matching records
            across {activePivot.rows.length.toLocaleString()} rows.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {mode === "store_sales" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Group Rows By (Pivot Y)
                  </label>
                  <select
                    value={rowDim}
                    onChange={(e) => {
                      setRowDim(e.target.value as OlapRowDim);
                      setDrillCell(null);
                      setVisibleRows(50);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="organization">Business Unit</option>
                    <option value="customer">Customer (Spending)</option>
                    <option value="product">Product / Item</option>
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
                    Compare Across (Pivot X)
                  </label>
                  <select
                    value={colDim}
                    onChange={(e) => {
                      setColDim(e.target.value as OlapColDim);
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="quarter">Quarter</option>
                    <option value="month">Month</option>
                    <option value="year">Year</option>
                    <option value="organization">Business Unit</option>
                    <option value="series">Series / Title</option>
                    <option value="category">Product Category</option>
                    <option value="none">Summary Only (No Split)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Measure
                  </label>
                  <select
                    value={measure}
                    onChange={(e) => setMeasure(e.target.value as OlapMeasure)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="revenue_usd">Total Spending / Revenue</option>
                    <option value="units_sold">Units Sold</option>
                    <option value="tx_count">Order Item Count</option>
                    <option value="avg_order_usd">Average Item Revenue</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Sort Rows
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as "value_desc" | "alpha")
                    }
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="value_desc">Highest Total First</option>
                    <option value="alpha">Alphabetical / Chronological</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Business Unit
                  </label>
                  <select
                    value={orgFilter}
                    onChange={(e) => setOrgFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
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
                    Slice: Exact Month
                  </label>
                  <select
                    value={monthFilter}
                    onChange={(e) => setMonthFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Months</option>
                    {uniqueMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Year
                  </label>
                  <select
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Years</option>
                    {uniqueYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Quarter
                  </label>
                  <select
                    value={quarterFilter}
                    onChange={(e) => setQuarterFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Quarters</option>
                    <option value="Q1">Q1</option>
                    <option value="Q2">Q2</option>
                    <option value="Q3">Q3</option>
                    <option value="Q4">Q4</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Series / Title
                  </label>
                  <select
                    value={seriesFilter}
                    onChange={(e) => setSeriesFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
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
                    Slice: Category
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Categories</option>
                    {uniqueCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-64">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Filter customer, product, IP, or TX..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <select
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value as TimeframeKey)}
                    className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">Rolling Window: All Time</option>
                    <option value="ytd">2026 YTD</option>
                    <option value="90d">Last 90 Days</option>
                    <option value="30d">Last 30 Days</option>
                  </select>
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
                    setSubRowDim("plan");
                    setSubMeasure(
                      next === "plans" ? "active_subs" : "payment_amount_usd",
                    );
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
                  <option value="plan">Subscription Tier</option>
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
          <div>
            <CardTitle className="text-base">Pivot Breakdown Matrix</CardTitle>
            {mode === "store_sales" && (
              <CardDescription>
                Click any value cell to drill down to the exact line-item orders.
              </CardDescription>
            )}
          </div>
          <Badge variant="outline">
            Total: {formatCell(activePivot.grandTotal)}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {activePivot.rows.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No records match the selected filters yet.
            </p>
          ) : (
            <>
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
                        <th key={c} className="py-2.5 px-3 text-right whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                      <th className="py-2.5 pl-3 text-right font-bold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activePivot.rows.slice(0, visibleRows).map((r) => (
                      <tr key={r} className="border-b last:border-0">
                        <td className="py-2.5 pr-4 font-medium max-w-[260px] truncate" title={r}>
                          {r}
                        </td>
                        {activePivot.cols.map((c) => {
                          const cellVal = activePivot.matrix[r]?.[c] ?? 0;
                          return (
                            <td key={c} className="py-2.5 px-3 text-right font-mono">
                              {mode === "store_sales" && cellVal > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDrillCell({ rowVal: r, colVal: c })
                                  }
                                  className="underline decoration-dotted underline-offset-4 hover:text-primary cursor-pointer"
                                  title="Drill down to underlying orders"
                                >
                                  {formatCell(cellVal)}
                                </button>
                              ) : (
                                formatCell(cellVal)
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 pl-3 text-right font-mono font-bold">
                          {mode === "store_sales" ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDrillCell({ rowVal: r, colVal: null })
                              }
                              className="underline decoration-dotted underline-offset-4 hover:text-primary cursor-pointer"
                              title="Drill down all matching orders for this row"
                            >
                              {formatCell(activePivot.rowTotals[r] ?? 0)}
                            </button>
                          ) : (
                            formatCell(activePivot.rowTotals[r] ?? 0)
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t font-bold bg-muted/30">
                      <td className="py-2.5 pr-4">Grand Total</td>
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

              {activePivot.rows.length > visibleRows && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Showing {Math.min(visibleRows, activePivot.rows.length)} of{" "}
                    {activePivot.rows.length} rows
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setVisibleRows((v) => v + 50)}
                    >
                      Show 50 more
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setVisibleRows(activePivot.rows.length)}
                    >
                      Show all
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Cell Drill-Down Panel */}
      {drillCell && mode === "store_sales" && (
        <Card className="border-indigo-500/40">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">
                Drill-Down Orders: {drillCell.rowVal}
                {drillCell.colVal ? ` × ${drillCell.colVal}` : ""}
              </CardTitle>
              <CardDescription>
                {drillTransactions.length.toLocaleString()} underlying line
                item(s) matching this cube intersection
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDrillCell(null)}
              className="gap-1 text-xs"
            >
              <X className="h-4 w-4" /> Close Drill-Down
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Order TX</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Org</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {drillTransactions.slice(0, 100).map((tx) => (
                    <tr key={tx.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">{tx.externalTxId}</td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {tx.txDate.slice(0, 10)}
                      </td>
                      <td className="py-2 pr-3">{tx.orgName}</td>
                      <td className="py-2 pr-3">{tx.customerName}</td>
                      <td className="py-2 pr-3">{tx.productName}</td>
                      <td className="py-2 pr-3 font-mono">{tx.quantity}</td>
                      <td className="py-2 text-right font-mono font-semibold">
                        {money(tx.totalAmountUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
