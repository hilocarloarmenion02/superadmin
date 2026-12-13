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
  computeOlapPivot,
  OlapColDim,
  OlapMeasure,
  OlapRowDim,
} from "@/lib/dw/olap";
import { Download, Layers } from "lucide-react";
import { useMemo, useState } from "react";

export default function OlapExplorerPage() {
  const { snapshot, money } = useWorkspace();

  const [rowDim, setRowDim] = useState<OlapRowDim>("organization");
  const [colDim, setColDim] = useState<OlapColDim>("quarter");
  const [measure, setMeasure] = useState<OlapMeasure>("revenue_usd");
  const [orgFilter, setOrgFilter] = useState("all");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [quarterFilter, setQuarterFilter] = useState("all");

  const uniqueSeries = useMemo(
    () =>
      Array.from(
        new Set(snapshot.transactions.map((t) => t.titleName).filter(Boolean)),
      ).sort(),
    [snapshot.transactions],
  );

  const pivot = useMemo(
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
    ],
  );

  const formatCell = (val: number) => {
    if (measure === "revenue_usd" || measure === "avg_order_usd") {
      return money(val);
    }
    return val.toLocaleString();
  };

  const exportPivotCsv = () => {
    const header = [rowDim, ...pivot.cols, "Total"];
    const rows = pivot.rows.map((r) => [
      r,
      ...pivot.cols.map((c) => pivot.matrix[r]?.[c] ?? 0),
      pivot.rowTotals[r] ?? 0,
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "loxada-olap-pivot.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Sales Breakdown Explorer
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare revenue, units sold, and orders across business units, series, categories, and time periods.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={exportPivotCsv} className="gap-1.5">
          <Download className="h-4 w-4" /> Download CSV
        </Button>
      </div>

      {/* Controls */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-500" />
            Customize Breakdown &amp; Filters
          </CardTitle>
          <CardDescription>
            Analyzing {pivot.cellCount} matching order item{pivot.cellCount === 1 ? "" : "s"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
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
                <option value="tx_count">Order Count</option>
                <option value="avg_order_usd">Average Item Revenue</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t">
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Filter: Business Unit
              </label>
              <select
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value)}
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="all">All Business Units</option>
                {snapshot.organizations.map((o) => (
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

          {/* Quick Time Granularity Bar */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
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
        </CardContent>
      </Card>

      {/* Breakdown Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Breakdown Summary</CardTitle>
          <Badge variant="outline">
            Total: {formatCell(pivot.grandTotal)}
          </Badge>
        </CardHeader>
        <CardContent>
          {pivot.rows.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No sales transactions match the selected filters yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2.5 pr-4 capitalize">{rowDim}</th>
                    {pivot.cols.map((c) => (
                      <th key={c} className="py-2.5 px-3 text-right">
                        {c}
                      </th>
                    ))}
                    <th className="py-2.5 pl-3 text-right font-bold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {pivot.rows.map((r) => (
                    <tr key={r} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium">{r}</td>
                      {pivot.cols.map((c) => (
                        <td key={c} className="py-2.5 px-3 text-right font-mono">
                          {formatCell(pivot.matrix[r]?.[c] ?? 0)}
                        </td>
                      ))}
                      <td className="py-2.5 pl-3 text-right font-mono font-bold">
                        {formatCell(pivot.rowTotals[r] ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t font-bold bg-muted/30">
                    <td className="py-2.5 pr-4">Total</td>
                    {pivot.cols.map((c) => (
                      <td key={c} className="py-2.5 px-3 text-right font-mono">
                        {formatCell(pivot.colTotals[c] ?? 0)}
                      </td>
                    ))}
                    <td className="py-2.5 pl-3 text-right font-mono">
                      {formatCell(pivot.grandTotal)}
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
