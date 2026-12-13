"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { BarChartSvg, ForecastLineChartSvg } from "@/components/loxada/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { computeRfmClusters } from "@/lib/dw/mining";
import { PrescriptiveDecision } from "@/lib/types";
import { Check, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function InsightsPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  const clusters = computeRfmClusters(snapshot.customers);

  const handleDecision = async (
    dec: PrescriptiveDecision,
    status: "approved" | "dismissed",
  ) => {
    setBusyId(dec.id);
    try {
      await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: dec.id,
          title: dec.title,
          category: dec.category,
          targetOrgSlug: dec.targetOrgSlug,
          recommendationText: dec.recommendationText,
          supportingMetrics: dec.supportingMetrics,
          status,
        }),
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Data Mining &amp; Prescriptive BI
        </h1>
        <p className="text-sm text-muted-foreground">
          RFM Customer Clustering, Cross-Org IP Association Rules, Regression
          Forecasting, and Executive Decision Aids (Topic 7).
        </p>
      </div>

      {/* Prescriptive Decisions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Prescriptive Executive Recommendations
          </CardTitle>
          <CardDescription>
            Decisions are recorded in the Central Control Plane with audit trail
            (never mutating department OLTP tables automatically).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshot.decisions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No persisted prescriptive decisions recorded in <code>prescriptive_decisions</code> yet.
            </p>
          ) : (
            snapshot.decisions.map((dec) => (
            <div
              key={dec.id}
              className="rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm">{dec.title}</span>
                  <Badge variant="outline" className="uppercase text-[10px]">
                    {dec.targetOrgSlug}
                  </Badge>
                  <Badge
                    variant={
                      dec.status === "approved"
                        ? "default"
                        : dec.status === "pending"
                          ? "secondary"
                          : "outline"
                    }
                    className="capitalize text-[10px]"
                  >
                    {dec.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {dec.recommendationText}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {Object.entries(dec.supportingMetrics).map(([k, v]) => (
                    <span
                      key={k}
                      className="text-[11px] bg-muted px-2 py-0.5 rounded"
                    >
                      {k}: <strong>{v}</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 shrink-0">
                <Button
                  size="sm"
                  disabled={busyId === dec.id || dec.status === "approved"}
                  onClick={() => handleDecision(dec, "approved")}
                  className="gap-1"
                >
                  <Check className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === dec.id || dec.status === "dismissed"}
                  onClick={() => handleDecision(dec, "dismissed")}
                  className="gap-1"
                >
                  <X className="h-3.5 w-3.5" /> Dismiss
                </Button>
              </div>
            </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* RFM Clustering + Forecast */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Customer Clustering (RFM Segmentation)
            </CardTitle>
            <CardDescription>
              Grouped by Recency, Frequency, and Monetary lifetime value.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <BarChartSvg
              data={clusters.map((c) => ({
                label: c.segment,
                subLabel: `${c.sharePct}%`,
                value: c.totalSpendUsd,
              }))}
              valueFormatter={(v) => money(v)}
              barColorClass="fill-amber-500"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Linear Regression Revenue Forecast
            </CardTitle>
            <CardDescription>
              Actuals vs OLS trend projection with ±8%/step confidence interval.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {snapshot.mining.forecast.length === 0 ? (
              <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                No live transactions or subscription revenue available yet to compute a forecast.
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

      {/* Association Rules */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Cross-Org IP Association Rules (Market Basket Analysis)
          </CardTitle>
          <CardDescription>
            Measures how Manga &amp; Anime engagement lifts Merchandise
            conversions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {snapshot.mining.associationRules.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No cross-organization co-occurrence rules computed yet (requires live customer transactions across multiple organizations).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Antecedent (If)</th>
                    <th className="py-2 pr-3">Consequent (Then)</th>
                    <th className="py-2 pr-3">Support</th>
                    <th className="py-2 pr-3">Confidence</th>
                    <th className="py-2 pr-3">Lift</th>
                    <th className="py-2">Business Insight</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.mining.associationRules.map((r, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 font-medium">{r.antecedent}</td>
                      <td className="py-2.5 pr-3 font-medium">{r.consequent}</td>
                      <td className="py-2.5 pr-3 font-mono">{r.supportPct}%</td>
                      <td className="py-2.5 pr-3 font-mono">
                        {r.confidencePct}%
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {r.lift}x
                      </td>
                      <td className="py-2.5 text-muted-foreground">{r.insight}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
