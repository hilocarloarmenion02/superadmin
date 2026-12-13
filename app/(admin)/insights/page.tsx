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
          Forecasts &amp; Insights
        </h1>
        <p className="text-sm text-muted-foreground">
          Customer value segments, cross-business buying patterns, revenue outlook, and recommended next steps.
        </p>
      </div>

      {/* Recommended Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Recommended Actions
          </CardTitle>
          <CardDescription>
            Approved actions are saved to your team log without modifying live store catalogs automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshot.decisions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No recommended actions recorded yet.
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
              Customer Value Segments
            </CardTitle>
            <CardDescription>
              Grouped by how recently, how often, and how much customers spend.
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
              3-Month Revenue Outlook
            </CardTitle>
            <CardDescription>
              Recent monthly revenue compared with projected 3-month range.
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

      {/* Cross-Business Buying Patterns */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Cross-Business Buying Patterns
          </CardTitle>
          <CardDescription>
            Shows how Manga &amp; Anime fans overlap with Merchandise purchases.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {snapshot.mining.associationRules.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No cross-business buying patterns detected yet (requires customer order history across multiple businesses).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">When Customers Buy...</th>
                    <th className="py-2 pr-3">They Also Buy...</th>
                    <th className="py-2 pr-3">Reach</th>
                    <th className="py-2 pr-3">Likelihood</th>
                    <th className="py-2 pr-3">Strength</th>
                    <th className="py-2">Summary</th>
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
