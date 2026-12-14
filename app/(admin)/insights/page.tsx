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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const clusters = computeRfmClusters(snapshot.customers);

  const handleDecision = async (
    dec: PrescriptiveDecision,
    status: "approved" | "dismissed",
  ) => {
    setBusyId(dec.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/decisions", {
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
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || "Failed to save decision status.");
        return;
      }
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
          Customer value segments, product bundles, revenue outlook, and live recommended actions.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      {/* Recommended Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Recommended Actions
          </CardTitle>
          <CardDescription>
            Automatically detected from live inventory, cancellation, payment, and engagement thresholds. Approvals are saved without mutating department databases automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshot.decisions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No recommended actions triggered right now.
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

      {/* Customer Value Segments + Revenue Forecast */}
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
                subLabel: `${c.count} (${c.sharePct}%)`,
                value: c.totalSpendUsd,
              }))}
              valueFormatter={(v) => money(v)}
              barColorClass="fill-amber-500"
            />
            <div className="overflow-x-auto border-t pt-3">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1.5 pr-3">Segment</th>
                    <th className="py-1.5 pr-3 text-right">Customers</th>
                    <th className="py-1.5 pr-3 text-right">Avg Spend</th>
                    <th className="py-1.5 text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {clusters.map((c) => (
                    <tr key={c.segment} className="border-b last:border-0">
                      <td className="py-1.5 pr-3 font-medium">
                        {c.segment}{" "}
                        <span className="text-muted-foreground font-normal">
                          ({c.sharePct}%)
                        </span>
                      </td>
                      <td className="py-1.5 pr-3 text-right font-mono">
                        {c.count.toLocaleString()}
                      </td>
                      <td className="py-1.5 pr-3 text-right font-mono">
                        {money(c.avgSpendUsd)}
                      </td>
                      <td className="py-1.5 text-right font-mono font-semibold">
                        {money(c.totalSpendUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              3-Month Revenue Outlook
            </CardTitle>
            <CardDescription>
              Recent monthly realized revenue compared with projected 3-month range.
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

      {/* Product Bundles & Cross-Business Patterns */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Product Bundles &amp; Cross-Business Buying Patterns
          </CardTitle>
          <CardDescription>
            Identifies items frequently bought together inside the same order as well as cross-business buyer overlap.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {snapshot.mining.associationRules.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No multi-item bundle or cross-business buying patterns detected yet.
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
