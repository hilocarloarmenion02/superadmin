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
  buildCustomerLookup,
  computeCustomerOlapPivot,
  computeEngagementOlapPivot,
  computeOlapPivot,
  computeSubscriptionOlapPivot,
  CustOlapColDim,
  CustOlapFilter,
  CustOlapMeasure,
  CustOlapRowDim,
  EngOlapMeasure,
  EngOlapRowDim,
  filterOlapCustomers,
  filterOlapTransactions,
  getCustDimValue,
  getOlapDimValue,
  OlapColDim,
  OlapMeasure,
  OlapRowDim,
  resolveCustomerForTx,
  SubOlapColDim,
  SubOlapMeasure,
  SubOlapRowDim,
  TimeframeKey,
  validateAndNormalizeCustOlapQuery,
  validateAndNormalizeOlapQuery,
} from "@/lib/dw/olap";
import { Activity, Download, Info, Layers, Search, Tv, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type ExplorerMode = "store_sales" | "customers" | "anime_subs" | "engagement";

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

  // Customer Registrations & Cohorts controls
  const [custRowDim, setCustRowDim] = useState<CustOlapRowDim>("signup_month");
  const [custColDim, setCustColDim] = useState<CustOlapColDim>("organization");
  const [custMeasure, setCustMeasure] =
    useState<CustOlapMeasure>("customer_count");
  const [custOrgFilter, setCustOrgFilter] = useState("all");
  const [custRfmFilter, setCustRfmFilter] = useState("all");
  const [custSignupYear, setCustSignupYear] = useState("all");
  const [custSignupMonth, setCustSignupMonth] = useState("all");
  const [custActivity, setCustActivity] = useState<
    "all" | "buyers" | "registered_only"
  >("all");
  const [custSearch, setCustSearch] = useState("");
  const [custSortBy, setCustSortBy] = useState<"value_desc" | "alpha">("alpha");

  // Anime Subscriptions & Payments controls
  const [subMode, setSubMode] = useState<"plans" | "payments">("plans");
  const [subRowDim, setSubRowDim] = useState<SubOlapRowDim>("plan");
  const [subColDim, setSubColDim] = useState<SubOlapColDim>("payment_status");
  const [subMeasure, setSubMeasure] = useState<SubOlapMeasure>("active_subs");

  // Catalog & Audience Engagement controls
  const [engRowDim, setEngRowDim] = useState<EngOlapRowDim>("organization");
  const [engMeasure, setEngMeasure] =
    useState<EngOlapMeasure>("follows_favorites");
  const [engOrgFilter, setEngOrgFilter] = useState("all");

  const customerLookup = useMemo(
    () => buildCustomerLookup(snapshot.customers),
    [snapshot.customers],
  );

  const { uniqueSignupYears, uniqueSignupMonths } = useMemo(() => {
    const ySet = new Set<string>();
    const mSet = new Set<string>();
    for (const c of snapshot.customers) {
      const iso = c.createdAt ?? "";
      if (/^\d{4}-\d{2}/.test(iso)) {
        ySet.add(iso.slice(0, 4));
        mSet.add(iso.slice(0, 7));
      }
    }
    return {
      uniqueSignupYears: Array.from(ySet).sort().reverse(),
      uniqueSignupMonths: Array.from(mSet).sort().reverse(),
    };
  }, [snapshot.customers]);

  const { uniqueSeries, uniqueCategories, uniqueYears, uniqueMonths } =
    useMemo(() => {
      const seriesSet = new Set<string>();
      const catSet = new Set<string>();
      const yearSet = new Set<string>();
      const monthSet = new Set<string>();

      for (const p of snapshot.products) {
        if (p.orgSlug === "anime") continue;
        if (orgFilter !== "all" && p.orgSlug !== orgFilter) continue;
        if (p.category) catSet.add(p.category);
      }
      for (const t of snapshot.transactions) {
        const ym = t.txDate.slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(ym)) {
          yearSet.add(ym.slice(0, 4));
          monthSet.add(ym);
        }
        if (t.orgSlug === "anime") continue;
        if (orgFilter !== "all" && t.orgSlug !== orgFilter) continue;
        if (t.titleName) seriesSet.add(t.titleName);
      }
      return {
        uniqueSeries: Array.from(seriesSet).sort(),
        uniqueCategories: Array.from(catSet).sort(),
        uniqueYears: Array.from(yearSet).sort().reverse(),
        uniqueMonths: Array.from(monthSet).sort().reverse(),
      };
    }, [snapshot.products, snapshot.transactions, orgFilter]);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const nextMode = sp.get("mode") as ExplorerMode | null;
    if (
      nextMode === "store_sales" ||
      nextMode === "customers" ||
      nextMode === "anime_subs" ||
      nextMode === "engagement"
    ) {
      setMode(nextMode);
    }
    const preset = sp.get("preset");
    if (preset === "signups_by_month") {
      setMode("customers");
      setCustRowDim("signup_month");
      setCustColDim("organization");
      setCustMeasure("customer_count");
      setCustSortBy("alpha");
      return;
    }
    if (preset === "customer_nov2026") {
      setMode("store_sales");
      setRowDim("customer");
      setColDim("organization");
      setMeasure("revenue_usd");
      setMonthFilter("2026-11");
      setSortBy("value_desc");
      return;
    }
    const row = sp.get("row") as OlapRowDim | null;
    const col = sp.get("col") as OlapColDim | null;
    const ms = sp.get("measure") as OlapMeasure | null;
    const org = sp.get("org");
    const m = sp.get("month");
    const y = sp.get("year");
    const tf = sp.get("timeframe") as TimeframeKey | null;
    const ser = sp.get("series");
    if (row) setRowDim(row);
    if (col) setColDim(col);
    if (ms) setMeasure(ms);
    if (org) setOrgFilter(org);
    if (m) setMonthFilter(m);
    if (y) setYearFilter(y);
    if (tf) setTimeframe(tf);
    if (ser) setSeriesFilter(ser);
    if (row === "tx_status") setIncludeCancelled(true);
  }, []);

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
      excludeAnime: false,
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

  const guardedQuery = useMemo(
    () => validateAndNormalizeOlapQuery(rowDim, colDim, activeFilters, measure),
    [rowDim, colDim, activeFilters, measure],
  );

  const storePivot = useMemo(
    () =>
      computeOlapPivot(
        snapshot.transactions,
        snapshot.products,
        guardedQuery.rowDim,
        guardedQuery.colDim,
        guardedQuery.measure,
        guardedQuery.filters,
        snapshot.customers,
      ),
    [
      snapshot.transactions,
      snapshot.products,
      snapshot.customers,
      guardedQuery,
    ],
  );

  const activeCustFilters = useMemo<CustOlapFilter>(
    () => ({
      orgSlug: custOrgFilter,
      rfmSegment: custRfmFilter,
      signupYear: custSignupYear,
      signupMonth: custSignupMonth,
      orderActivity: custActivity,
      search: custSearch,
      sortBy: custSortBy,
    }),
    [
      custOrgFilter,
      custRfmFilter,
      custSignupYear,
      custSignupMonth,
      custActivity,
      custSearch,
      custSortBy,
    ],
  );

  const guardedCustQuery = useMemo(
    () =>
      validateAndNormalizeCustOlapQuery(
        custRowDim,
        custColDim,
        activeCustFilters,
      ),
    [custRowDim, custColDim, activeCustFilters],
  );

  const custPivot = useMemo(
    () =>
      computeCustomerOlapPivot(
        snapshot.customers,
        custRowDim,
        guardedCustQuery.colDim,
        custMeasure,
        guardedCustQuery.filters,
      ),
    [snapshot.customers, custRowDim, guardedCustQuery, custMeasure],
  );

  // Engagement metric validity guard based on actual non-zero org data
  const engagementCapability = useMemo(() => {
    const scoped = snapshot.engagementFacts.filter(
      (e) => engOrgFilter === "all" || e.orgSlug === engOrgFilter,
    );
    return {
      hasRatings: scoped.some((e) => e.rating > 0),
      hasViews: scoped.some((e) => e.viewsCount > 0),
      hasFollows: scoped.some((e) => e.followsOrFavorites > 0),
    };
  }, [snapshot.engagementFacts, engOrgFilter]);

  const subPivot = useMemo(
    () =>
      computeSubscriptionOlapPivot(
        snapshot.transactions,
        snapshot.subscriptionFacts,
        subMode,
        subRowDim,
        subMeasure,
        subColDim,
        snapshot.customers,
      ),
    [
      snapshot.transactions,
      snapshot.subscriptionFacts,
      snapshot.customers,
      subMode,
      subRowDim,
      subMeasure,
      subColDim,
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
      : mode === "customers"
        ? custPivot
        : mode === "anime_subs"
          ? subPivot
          : engPivot;

  const drillTransactions = useMemo(() => {
    if (!drillCell || mode !== "store_sales") return [];
    const productByName = new Map(snapshot.products.map((p) => [p.name, p]));
    const scoped = filterOlapTransactions(
      snapshot.transactions,
      snapshot.products,
      guardedQuery.filters,
    );
    return scoped.filter((tx) => {
      const rVal = getOlapDimValue(
        tx,
        productByName,
        guardedQuery.rowDim,
        customerLookup,
      );
      if (rVal !== drillCell.rowVal) return false;
      if (drillCell.colVal !== null && guardedQuery.colDim !== "none") {
        const cVal = getOlapDimValue(
          tx,
          productByName,
          guardedQuery.colDim,
          customerLookup,
        );
        if (cVal !== drillCell.colVal) return false;
      }
      return true;
    });
  }, [
    drillCell,
    mode,
    snapshot.transactions,
    snapshot.products,
    customerLookup,
    guardedQuery,
  ]);

  const drillCustomers = useMemo(() => {
    if (!drillCell || mode !== "customers") return [];
    const scoped = filterOlapCustomers(
      snapshot.customers,
      guardedCustQuery.filters,
    );
    return scoped
      .filter((c) => {
        if (getCustDimValue(c, custRowDim) !== drillCell.rowVal) return false;
        if (drillCell.colVal !== null && guardedCustQuery.colDim !== "none") {
          if (getCustDimValue(c, guardedCustQuery.colDim) !== drillCell.colVal) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
        return dateCmp !== 0 ? dateCmp : b.totalSpentUsd - a.totalSpentUsd;
      });
  }, [drillCell, mode, snapshot.customers, guardedCustQuery, custRowDim]);

  const applyPreset = (
    preset:
      | "customer_nov2026"
      | "org_quarter"
      | "series_org"
      | "payment_month"
      | "signups_by_month"
      | "profit_by_series",
  ) => {
    setDrillCell(null);
    setVisibleRows(50);

    if (preset === "signups_by_month") {
      setMode("customers");
      setCustRowDim("signup_month");
      setCustColDim("organization");
      setCustMeasure("customer_count");
      setCustOrgFilter("all");
      setCustRfmFilter("all");
      setCustSignupYear("all");
      setCustSignupMonth("all");
      setCustActivity("all");
      setCustSearch("");
      setCustSortBy("alpha");
      return;
    }

    setMode("store_sales");
    setOrgFilter("all");
    setSeriesFilter("all");
    setCategoryFilter("all");
    setYearFilter("all");
    setQuarterFilter("all");
    setTimeframe("all");
    setSearchFilter("");
    setSortBy("value_desc");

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
    } else if (preset === "profit_by_series") {
      setRowDim("series");
      setColDim("organization");
      setMeasure("gross_profit_usd");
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
      if (
        guardedQuery.measure === "revenue_usd" ||
        guardedQuery.measure === "cost_usd" ||
        guardedQuery.measure === "gross_profit_usd" ||
        guardedQuery.measure === "avg_order_usd"
      ) {
        return money(val);
      }
      return val.toLocaleString();
    }
    if (mode === "customers") {
      if (
        custMeasure === "total_spent_usd" ||
        custMeasure === "avg_spent_usd"
      ) {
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
      mode === "store_sales"
        ? guardedQuery.rowDim
        : mode === "customers"
          ? custRowDim
          : mode === "anime_subs"
            ? subRowDim
            : engRowDim,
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
            onClick={() => {
              setMode("store_sales");
              setDrillCell(null);
            }}
            className="gap-1.5"
          >
            <Layers className="h-3.5 w-3.5" />
            Company Revenue &amp; Sales Cube (All 3 Units)
          </Button>
          <Button
            size="sm"
            variant={mode === "customers" ? "default" : "outline"}
            onClick={() => {
              setMode("customers");
              setDrillCell(null);
            }}
            className="gap-1.5"
          >
            <Users className="h-3.5 w-3.5" />
            Customer Registrations &amp; Cohorts
          </Button>
          <Button
            size="sm"
            variant={mode === "anime_subs" ? "default" : "outline"}
            onClick={() => {
              setMode("anime_subs");
              setDrillCell(null);
            }}
            className="gap-1.5"
          >
            <Tv className="h-3.5 w-3.5" />
            Subscriptions &amp; Payments (Anime)
          </Button>
          <Button
            size="sm"
            variant={mode === "engagement" ? "default" : "outline"}
            onClick={() => {
              setMode("engagement");
              setDrillCell(null);
            }}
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
            onClick={() => applyPreset("signups_by_month")}
          >
            Signups (Month × Unit)
          </Button>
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
            onClick={() => applyPreset("profit_by_series")}
          >
            Gross Profit by IP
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
              : mode === "customers"
                ? "Customer Registration Cohorts, Loyalty & Spend Cube"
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
              <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  Question Summary:{" "}
                </span>
                Showing{" "}
                <strong className="text-foreground">
                  {guardedQuery.measure === "revenue_usd"
                    ? "Total Spending / Revenue"
                    : guardedQuery.measure === "cost_usd"
                      ? "Item Cost (COGS)"
                      : guardedQuery.measure === "gross_profit_usd"
                        ? "Gross Profit (Sales − COGS)"
                        : guardedQuery.measure === "units_sold"
                          ? "Units Sold"
                          : guardedQuery.measure === "tx_count"
                            ? "Order / Payment Count"
                            : "Average Transaction Revenue"}
                </strong>{" "}
                grouped by{" "}
                <strong className="text-foreground">
                  {guardedQuery.rowDim.replace(/_/g, " ")}
                </strong>
                {guardedQuery.colDim !== "none" ? (
                  <>
                    {" "}
                    compared across{" "}
                    <strong className="text-foreground">
                      {guardedQuery.colDim.replace(/_/g, " ")}
                    </strong>
                  </>
                ) : (
                  " (summary total)"
                )}
                {guardedQuery.filters.orgSlug !== "all"
                  ? ` inside ${guardedQuery.filters.orgSlug}`
                  : guardedQuery.filters.excludeAnime
                    ? " across Manga & Merchandise (Anime excluded for retail metric)"
                    : " across all 3 units (Manga, Anime & Merch)"}
                {guardedQuery.filters.month !== "all"
                  ? ` during ${guardedQuery.filters.month}`
                  : guardedQuery.filters.year !== "all"
                    ? ` in ${guardedQuery.filters.year}`
                    : ""}
                .
              </div>
              <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/20 px-3 py-2 text-[11px]">
                <span className="font-semibold text-muted-foreground">
                  Roll-Up / Drill-Down Hierarchies:
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">Time:</span>
                  {(["year", "quarter", "month"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setRowDim(lvl);
                        setDrillCell(null);
                      }}
                      className={`rounded px-2 py-0.5 capitalize cursor-pointer ${
                        rowDim === lvl
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "border bg-background hover:bg-muted"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">Catalog:</span>
                  {([
                    ["organization", "Unit"],
                    ["category", "Category"],
                    ["series", "Series"],
                    ["product", "Product"],
                  ] as const).map(([lvl, label]) => {
                    const animeDisabled =
                      orgFilter === "anime" &&
                      (lvl === "category" || lvl === "series");
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={animeDisabled}
                        onClick={() => {
                          setRowDim(lvl);
                          if ((lvl as string) === (colDim as string)) {
                            setColDim("none");
                          }
                          setDrillCell(null);
                        }}
                        className={`rounded px-2 py-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          guardedQuery.rowDim === lvl
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "border bg-background hover:bg-muted"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">Joined Cohort:</span>
                  {([
                    ["signup_year", "Signup Year"],
                    ["signup_month", "Signup Month"],
                  ] as const).map(([lvl, label]) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setRowDim(lvl);
                        setDrillCell(null);
                      }}
                      className={`rounded px-2 py-0.5 cursor-pointer ${
                        rowDim === lvl
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "border bg-background hover:bg-muted"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Group Rows By (Pivot Y)
                  </label>
                  <select
                    value={guardedQuery.rowDim}
                    onChange={(e) => {
                      const nextRow = e.target.value as OlapRowDim;
                      setRowDim(nextRow);
                      if ((nextRow as string) === (colDim as string)) {
                        setColDim("none");
                      }
                      if (nextRow === "tx_status") {
                        setIncludeCancelled(true);
                      }
                      setDrillCell(null);
                      setVisibleRows(50);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="organization">Business Unit</option>
                    <option value="customer">Customer (Spending)</option>
                    <option value="signup_year">Customer Signup Year</option>
                    <option value="signup_month">Customer Signup Month</option>
                    <option value="rfm_segment">Customer Loyalty (RFM)</option>
                    <option value="product">Product / Plan</option>
                    <option value="series" disabled={orgFilter === "anime"}>
                      Series / Title {orgFilter === "anime" ? "(Manga & Merch only)" : ""}
                    </option>
                    <option value="category" disabled={orgFilter === "anime"}>
                      Product Category {orgFilter === "anime" ? "(Manga & Merch only)" : ""}
                    </option>
                    <option value="payment_method">Payment Method</option>
                    <option value="tx_status">Order / Payment Status</option>
                    <option value="year">Transaction Year</option>
                    <option value="quarter">Transaction Quarter</option>
                    <option value="month">Transaction Month</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Compare Across (Pivot X)
                  </label>
                  <select
                    value={guardedQuery.colDim}
                    onChange={(e) => {
                      setColDim(e.target.value as OlapColDim);
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option
                      value="quarter"
                      disabled={
                        guardedQuery.rowDim === "quarter" ||
                        guardedQuery.rowDim === "year" ||
                        guardedQuery.rowDim === "month" ||
                        monthFilter !== "all"
                      }
                    >
                      Transaction Quarter
                    </option>
                    <option
                      value="month"
                      disabled={
                        guardedQuery.rowDim === "month" ||
                        guardedQuery.rowDim === "year" ||
                        guardedQuery.rowDim === "quarter" ||
                        monthFilter !== "all"
                      }
                    >
                      Transaction Month
                    </option>
                    <option
                      value="year"
                      disabled={
                        guardedQuery.rowDim === "year" ||
                        guardedQuery.rowDim === "quarter" ||
                        guardedQuery.rowDim === "month" ||
                        monthFilter !== "all"
                      }
                    >
                      Transaction Year
                    </option>
                    <option
                      value="organization"
                      disabled={
                        guardedQuery.rowDim === "organization" ||
                        orgFilter !== "all"
                      }
                    >
                      Business Unit
                    </option>
                    <option
                      value="series"
                      disabled={
                        guardedQuery.rowDim === "series" || orgFilter === "anime"
                      }
                    >
                      Series / Title
                    </option>
                    <option
                      value="category"
                      disabled={
                        guardedQuery.rowDim === "category" ||
                        orgFilter === "anime"
                      }
                    >
                      Product Category
                    </option>
                    <option
                      value="signup_year"
                      disabled={
                        guardedQuery.rowDim === "signup_year" ||
                        guardedQuery.rowDim === "signup_month"
                      }
                    >
                      Customer Signup Year
                    </option>
                    <option
                      value="signup_month"
                      disabled={
                        guardedQuery.rowDim === "signup_month" ||
                        guardedQuery.rowDim === "signup_year"
                      }
                    >
                      Customer Signup Month
                    </option>
                    <option
                      value="rfm_segment"
                      disabled={guardedQuery.rowDim === "rfm_segment"}
                    >
                      Customer Loyalty (RFM)
                    </option>
                    <option value="none">Summary Only (No Split)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Measure
                  </label>
                  <select
                    value={guardedQuery.measure}
                    onChange={(e) => setMeasure(e.target.value as OlapMeasure)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="revenue_usd">Total Spending / Revenue</option>
                    <option value="cost_usd" disabled={orgFilter === "anime"}>
                      Item Cost (COGS — Manga &amp; Merch only)
                    </option>
                    <option
                      value="gross_profit_usd"
                      disabled={orgFilter === "anime"}
                    >
                      Gross Profit (Sales − COGS — Manga &amp; Merch)
                    </option>
                    <option value="units_sold" disabled={orgFilter === "anime"}>
                      Units Sold (Physical/Print — Manga &amp; Merch)
                    </option>
                    <option value="tx_count">Order / Payment Count</option>
                    <option value="avg_order_usd">Average Transaction Revenue</option>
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
                    onChange={(e) => {
                      const nextOrg = e.target.value;
                      setOrgFilter(nextOrg);
                      setSeriesFilter("all");
                      setCategoryFilter("all");
                      if (nextOrg !== "all" && colDim === "organization") {
                        setColDim("none");
                      }
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All 3 Business Units</option>
                    {snapshot.organizations.map((o) => (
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
                    onChange={(e) => {
                      const val = e.target.value;
                      setMonthFilter(val);
                      if (val !== "all") {
                        setTimeframe("all");
                        const [y, m] = val.split("-");
                        setYearFilter(y);
                        setQuarterFilter(`Q${Math.ceil(Number(m) / 3)}`);
                      }
                    }}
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
                    onChange={(e) => {
                      setYearFilter(e.target.value);
                      if (e.target.value !== "all") {
                        setTimeframe("all");
                        setMonthFilter("all");
                      }
                    }}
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
                    onChange={(e) => {
                      setQuarterFilter(e.target.value);
                      if (e.target.value !== "all") {
                        setTimeframe("all");
                        setMonthFilter("all");
                      }
                    }}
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
                    disabled={orgFilter === "anime"}
                    onChange={(e) => setSeriesFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs disabled:opacity-50"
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
                    disabled={orgFilter === "anime"}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs disabled:opacity-50"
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
                    onChange={(e) => {
                      const val = e.target.value as TimeframeKey;
                      setTimeframe(val);
                      if (val !== "all") {
                        setYearFilter("all");
                        setQuarterFilter("all");
                        setMonthFilter("all");
                      }
                    }}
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
                  <span>Include cancelled, pending Anime &amp; failed orders</span>
                </label>
              </div>
            </>
          )}

          {mode === "customers" && (
            <>
              <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  Question Summary:{" "}
                </span>
                Showing{" "}
                <strong className="text-foreground">
                  {custMeasure === "customer_count"
                    ? "Registered Accounts"
                    : custMeasure === "total_spent_usd"
                      ? "Lifetime Spending"
                      : custMeasure === "total_orders"
                        ? "Completed Orders"
                        : "Average Spend per Account"}
                </strong>{" "}
                grouped by{" "}
                <strong className="text-foreground">
                  {custRowDim.replace(/_/g, " ")}
                </strong>
                {guardedCustQuery.colDim !== "none" ? (
                  <>
                    {" "}
                    compared across{" "}
                    <strong className="text-foreground">
                      {guardedCustQuery.colDim.replace(/_/g, " ")}
                    </strong>
                  </>
                ) : (
                  " (summary total)"
                )}
                {custOrgFilter !== "all"
                  ? ` inside ${custOrgFilter}`
                  : " across all 3 Business Units"}
                .
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/20 px-3 py-2 text-[11px]">
                <span className="font-semibold text-muted-foreground">
                  Roll-Up / Drill-Down Signup Cohort:
                </span>
                {(
                  [
                    ["signup_year", "Signup Year"],
                    ["signup_quarter", "Signup Quarter"],
                    ["signup_month", "Signup Month"],
                  ] as const
                ).map(([lvl, label]) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setCustRowDim(lvl);
                      setDrillCell(null);
                    }}
                    className={`rounded px-2 py-0.5 cursor-pointer ${
                      custRowDim === lvl
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "border bg-background hover:bg-muted"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Group Rows By (Pivot Y)
                  </label>
                  <select
                    value={custRowDim}
                    onChange={(e) => {
                      setCustRowDim(e.target.value as CustOlapRowDim);
                      setDrillCell(null);
                      setVisibleRows(50);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="signup_month">Registered Month</option>
                    <option value="signup_quarter">Registered Quarter</option>
                    <option value="signup_year">Registered Year</option>
                    <option value="organization">Primary Business Unit</option>
                    <option value="rfm_segment">RFM Loyalty Tier</option>
                    <option value="order_activity">Order Activity (Buyers vs 0-Order)</option>
                    <option value="account_type">Account Tier / Role</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Compare Across (Pivot X)
                  </label>
                  <select
                    value={guardedCustQuery.colDim}
                    onChange={(e) => {
                      setCustColDim(e.target.value as CustOlapColDim);
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option
                      value="organization"
                      disabled={custRowDim === "organization" || custOrgFilter !== "all"}
                    >
                      Primary Business Unit
                    </option>
                    <option
                      value="rfm_segment"
                      disabled={custRowDim === "rfm_segment" || custRfmFilter !== "all"}
                    >
                      RFM Loyalty Tier
                    </option>
                    <option
                      value="order_activity"
                      disabled={custRowDim === "order_activity" || custActivity !== "all"}
                    >
                      Order Activity (Buyers vs 0-Order)
                    </option>
                    <option
                      value="signup_year"
                      disabled={
                        custRowDim === "signup_year" ||
                        custRowDim === "signup_quarter" ||
                        custRowDim === "signup_month" ||
                        custSignupMonth !== "all"
                      }
                    >
                      Registered Year
                    </option>
                    <option
                      value="account_type"
                      disabled={custRowDim === "account_type"}
                    >
                      Account Tier / Role
                    </option>
                    <option value="none">Summary Only (No Split)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Measure
                  </label>
                  <select
                    value={custMeasure}
                    onChange={(e) =>
                      setCustMeasure(e.target.value as CustOlapMeasure)
                    }
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="customer_count">Registered Accounts</option>
                    <option value="total_spent_usd">Lifetime Spending</option>
                    <option value="total_orders">Completed Orders</option>
                    <option value="avg_spent_usd">Average Spend per Account</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Sort Rows
                  </label>
                  <select
                    value={custSortBy}
                    onChange={(e) =>
                      setCustSortBy(e.target.value as "value_desc" | "alpha")
                    }
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="alpha">Chronological / A–Z</option>
                    <option value="value_desc">Highest Total First</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Business Unit
                  </label>
                  <select
                    value={custOrgFilter}
                    onChange={(e) => {
                      setCustOrgFilter(e.target.value);
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All 3 Units</option>
                    {snapshot.organizations.map((o) => (
                      <option key={o.slug} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Signup Month
                  </label>
                  <select
                    value={custSignupMonth}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustSignupMonth(val);
                      if (val !== "all") setCustSignupYear(val.slice(0, 4));
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Signup Months</option>
                    {uniqueSignupMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Signup Year
                  </label>
                  <select
                    value={custSignupYear}
                    onChange={(e) => {
                      setCustSignupYear(e.target.value);
                      if (e.target.value !== "all") setCustSignupMonth("all");
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Signup Years</option>
                    {uniqueSignupYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Loyalty Tier
                  </label>
                  <select
                    value={custRfmFilter}
                    onChange={(e) => {
                      setCustRfmFilter(e.target.value);
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All RFM Tiers</option>
                    <option value="Champions">Champions</option>
                    <option value="Loyal">Loyal</option>
                    <option value="Potential">Potential</option>
                    <option value="At-Risk">At-Risk</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Slice: Activity
                  </label>
                  <select
                    value={custActivity}
                    onChange={(e) => {
                      setCustActivity(
                        e.target.value as "all" | "buyers" | "registered_only",
                      );
                      setDrillCell(null);
                    }}
                    className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <option value="all">All Accounts</option>
                    <option value="buyers">Buyers (&gt;=1 order)</option>
                    <option value="registered_only">Registered Only (0 orders)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Filter Name / Email
                  </label>
                  <Input
                    value={custSearch}
                    onChange={(e) => {
                      setCustSearch(e.target.value);
                      setDrillCell(null);
                    }}
                    placeholder="Name, email, tier..."
                    className="mt-1 h-8 text-xs"
                  />
                </div>
              </div>
            </>
          )}

          {mode === "anime_subs" && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                    setSubColDim("payment_status");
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
                  Group Rows By (Pivot Y)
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
                      <option value="month">Payment Month</option>
                      <option value="signup_month">Subscriber Signup Month</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Compare Across (Pivot X)
                </label>
                <select
                  value={subMode === "plans" ? "none" : subColDim}
                  disabled={subMode === "plans"}
                  onChange={(e) => setSubColDim(e.target.value as SubOlapColDim)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60"
                >
                  <option value="payment_status" disabled={subRowDim === "payment_status"}>
                    Approval Status
                  </option>
                  <option value="payment_method" disabled={subRowDim === "payment_method"}>
                    Payment Method
                  </option>
                  <option value="plan" disabled={subRowDim === "plan"}>
                    Subscription Tier
                  </option>
                  <option value="month" disabled={subRowDim === "month"}>
                    Payment Month
                  </option>
                  <option value="none">Summary Only (No Split)</option>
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
                  onChange={(e) => {
                    const nextOrg = e.target.value;
                    setEngOrgFilter(nextOrg);
                    if (nextOrg === "manga" && (engMeasure === "avg_rating" || engMeasure === "views")) {
                      setEngMeasure("follows_favorites");
                    } else if (nextOrg === "anime" && engMeasure === "views") {
                      setEngMeasure("avg_rating");
                    }
                  }}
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
                  <option value="follows_favorites" disabled={!engagementCapability.hasFollows}>
                    Follows &amp; Favorites
                  </option>
                  <option value="episodes_chapters">Chapters &amp; Episodes</option>
                  <option value="avg_rating" disabled={!engagementCapability.hasRatings}>
                    Average Rating (Anime only — Manga has 0 reviews)
                  </option>
                  <option value="views" disabled={!engagementCapability.hasViews}>
                    Reader Views (0 tracked in source DBs)
                  </option>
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
            {(mode === "store_sales" || mode === "customers") && (
              <CardDescription>
                {mode === "store_sales"
                  ? "Click any value cell to drill down to the exact line-item orders."
                  : "Click any value cell to inspect the individual registered customer accounts in that cohort."}
              </CardDescription>
            )}
          </div>
          <Badge variant="outline">
            Total: {formatCell(activePivot.grandTotal)}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {((mode === "store_sales" && guardedQuery.warnings.length > 0) ||
            (mode === "customers" && guardedCustQuery.warnings.length > 0) ||
            ((mode === "store_sales" || mode === "customers") &&
              activePivot.cols.length > 14)) && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {(mode === "store_sales"
                  ? guardedQuery.warnings
                  : guardedCustQuery.warnings
                ).map((w) => (
                  <div key={w}>{w}</div>
                ))}
                {activePivot.cols.length > 14 && (
                  <div>
                    Showing {activePivot.cols.length} columns — narrow by Year or Business Unit for easier reading.
                  </div>
                )}
              </div>
            </div>
          )}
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
                          ? guardedQuery.rowDim.replace(/_/g, " ")
                          : mode === "customers"
                            ? custRowDim.replace(/_/g, " ")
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
                          const canDrill =
                            (mode === "store_sales" || mode === "customers") &&
                            cellVal > 0;
                          return (
                            <td key={c} className="py-2.5 px-3 text-right font-mono">
                              {canDrill ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDrillCell({ rowVal: r, colVal: c })
                                  }
                                  className="underline decoration-dotted underline-offset-4 hover:text-primary cursor-pointer"
                                  title={
                                    mode === "store_sales"
                                      ? "Drill down to underlying orders"
                                      : "Drill down to customer accounts"
                                  }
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
                          {mode === "store_sales" || mode === "customers" ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDrillCell({ rowVal: r, colVal: null })
                              }
                              className="underline decoration-dotted underline-offset-4 hover:text-primary cursor-pointer"
                              title="Drill down all matching records for this row"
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
                    <th className="py-2 pr-3">Order Date</th>
                    <th className="py-2 pr-3">Org</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Joined</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {drillTransactions.slice(0, 100).map((tx) => {
                    const cust = resolveCustomerForTx(tx, customerLookup);
                    const displayName = cust?.name || tx.customerName;
                    const displayEmail =
                      cust?.email &&
                      !cust.email.endsWith(".loxada.com") &&
                      !cust.email.endsWith(".invalid")
                        ? cust.email
                        : null;
                    return (
                      <tr key={tx.id} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-mono">{tx.externalTxId}</td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {tx.txDate.slice(0, 10)}
                        </td>
                        <td className="py-2 pr-3">{tx.orgName}</td>
                        <td className="py-2 pr-3" title={displayEmail ?? undefined}>
                          {displayName}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {cust?.createdAt ? cust.createdAt.slice(0, 10) : "—"}
                        </td>
                        <td className="py-2 pr-3">{tx.productName}</td>
                        <td className="py-2 pr-3 font-mono">{tx.quantity}</td>
                        <td className="py-2 text-right font-mono font-semibold">
                          {money(tx.totalAmountUsd)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Customer Registrations Cohort Drill-Down Panel */}
      {drillCell && mode === "customers" && (
        <Card className="border-indigo-500/40">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">
                Drill-Down Accounts: {drillCell.rowVal}
                {drillCell.colVal ? ` × ${drillCell.colVal}` : ""}
              </CardTitle>
              <CardDescription>
                {drillCustomers.length.toLocaleString()} registered account(s)
                matching this cohort cell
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
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Unit</th>
                    <th className="py-2 pr-3">RFM</th>
                    <th className="py-2 pr-3">Joined</th>
                    <th className="py-2 pr-3">Last Active</th>
                    <th className="py-2 pr-3 text-right">Orders</th>
                    <th className="py-2 text-right">Total Spent</th>
                  </tr>
                </thead>
                <tbody>
                  {drillCustomers.slice(0, 100).map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{c.name}</td>
                      <td className="py-2 pr-3 text-muted-foreground font-mono text-[11px]">
                        {c.email}
                      </td>
                      <td className="py-2 pr-3 uppercase">{c.primaryOrgSlug}</td>
                      <td className="py-2 pr-3">{c.rfmSegment}</td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {c.createdAt ? c.createdAt.slice(0, 10) : "—"}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {(c.lastSignInAt || c.lastActivityAt).slice(0, 10)}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {c.totalOrders}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold">
                        {money(c.totalSpentUsd)}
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
