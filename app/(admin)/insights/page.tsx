"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { ForecastLineChartSvg } from "@/components/loxada/charts";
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
  computeAssociationRules,
  computeRfmClusters,
  computeSalesForecast,
} from "@/lib/dw/mining";
import { PrescriptiveDecision } from "@/lib/types";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Layers,
  Sparkles,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export default function InsightsPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const intel = snapshot.intelligence;

  const rfmSegments = useMemo(
    () => computeRfmClusters(snapshot.customers),
    [snapshot.customers],
  );

  const basketRules = useMemo(
    () => computeAssociationRules(snapshot.transactions),
    [snapshot.transactions],
  );

  const forecastPoints = useMemo(
    () =>
      computeSalesForecast(snapshot.transactions, snapshot.subscriptionFacts),
    [snapshot.transactions, snapshot.subscriptionFacts],
  );

  const handleDecision = async (
    decision: PrescriptiveDecision,
    status: "approved" | "dismissed",
  ) => {
    setBusyId(decision.id);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: decision.id,
          title: decision.title,
          category: decision.category,
          targetOrgSlug: decision.targetOrgSlug,
          recommendationText: decision.recommendationText,
          supportingMetrics: decision.supportingMetrics,
          status,
        }),
      });
      if (res.ok) {
        setStatusMessage(
          `Saved "${decision.title}" as ${status.toUpperCase()}.`,
        );
        router.refresh();
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage(err.error || "Failed to update recommendation.");
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Executive Intelligence, Forecasts &amp; Recommendations
        </h1>
        <p className="text-sm text-muted-foreground">
          Unites Descriptive cross-org IP coverage, Diagnostic SCD2 price
          impacts, Predictive OLS &amp; stockout runway, and Prescriptive owner
          decisions.
        </p>
      </div>

      {/* 1. Cross-Company IP Gap Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-500" />
            Cross-Company Franchise &amp; IP Gap Matrix
          </CardTitle>
          <CardDescription>
            Identifies high-demand Manga IPs lacking official Anime episodes or
            LOXADA ACM merchandise lines
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Franchise / Series</th>
                  <th className="py-2 pr-3">Manga Follows</th>
                  <th className="py-2 pr-3">Anime Episodes</th>
                  <th className="py-2 pr-3">Anime Rating</th>
                  <th className="py-2 pr-3">Merch Revenue</th>
                  <th className="py-2">Diagnostic Opportunity</th>
                </tr>
              </thead>
              <tbody>
                {(intel?.franchiseCoverage ?? []).map((row) => (
                  <tr key={row.franchise} className="border-b last:border-0">
                    <td className="py-2.5 pr-3 font-semibold">
                      {row.franchise}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      {row.mangaFollows.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      {row.animeEpisodes.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      {row.animeRating > 0
                        ? `${row.animeRating.toFixed(1)}/10`
                        : "—"}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold">
                      {money(row.merchRevenueUsd)}
                    </td>
                    <td className="py-2.5">
                      <span className="inline-block rounded bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                        {row.gapNote}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 2. Predictive Outlook + Days-to-Stockout Runway */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" />
              3-Month Revenue Forecast (OLS Regression)
            </CardTitle>
            <CardDescription>
              Historical monthly realized trajectory paired with projected upper/lower
              confidence bounds
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ForecastLineChartSvg
              points={forecastPoints}
              valueFormatter={money}
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              {forecastPoints
                .filter((f) => f.actualUsd === null)
                .map((f) => (
                  <div key={f.period} className="rounded-lg border p-2.5">
                    <div className="text-[11px] text-muted-foreground">
                      {f.period}
                    </div>
                    <div className="font-bold text-sm mt-0.5">
                      {money(f.projectedUsd)}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      {money(f.lowerBoundUsd)} – {money(f.upperBoundUsd)}
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Days-to-Stockout Runway
            </CardTitle>
            <CardDescription>
              Physical inventory depletion velocity calculated from trailing
              order demand
            </CardDescription>
          </CardHeader>
          <CardContent>
            {intel?.stockoutRunway?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Variant</th>
                      <th className="py-2 pr-3">On Hand</th>
                      <th className="py-2 pr-3">Daily Burn</th>
                      <th className="py-2 text-right">Est. Runway</th>
                    </tr>
                  </thead>
                  <tbody>
                    {intel.stockoutRunway.map((row) => (
                      <tr key={row.sku} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-medium">
                          {row.productName}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {row.sizeOrFormat}
                        </td>
                        <td className="py-2 pr-3 font-mono">{row.stock}</td>
                        <td className="py-2 pr-3 font-mono">
                          {row.avgDailyUnits.toFixed(2)}/d
                        </td>
                        <td className="py-2 text-right">
                          <Badge
                            variant={
                              row.estDaysLeft <= 14 ? "destructive" : "secondary"
                            }
                            className="font-mono text-[10px]"
                          >
                            {row.estDaysLeft} days
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No fast-depleting physical variants currently below 90-day
                runway.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 3. SCD2 Price Change Impact + Customer RFM & Association Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-500" />
              SCD Type 2 Price Changes
            </CardTitle>
            <CardDescription>
              Historical price revisions tracked across dim_product versions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {intel?.priceImpacts?.length ? (
              intel.priceImpacts.map((p) => (
                <div
                  key={`${p.naturalProductId}-${p.changedAt}`}
                  className="rounded-lg border p-2.5 space-y-1"
                >
                  <div className="font-medium truncate">{p.productName}</div>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>
                      {money(p.oldPriceUsd)} →{" "}
                      <strong className="text-foreground">
                        {money(p.newPriceUsd)}
                      </strong>
                    </span>
                    <span className="text-[10px]">
                      {p.changedAt.slice(0, 10)}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">
                No historical price transitions recorded in dim_product SCD2
                yet. Future catalog price edits appear here automatically.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-500" />
              RFM Customer Segmentation
            </CardTitle>
            <CardDescription>
              Recency, Frequency &amp; Spend tier distribution across unified
              buyers
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {rfmSegments.map((seg) => (
              <div
                key={seg.segment}
                className="flex items-center justify-between border-b last:border-0 pb-2"
              >
                <div>
                  <div className="font-semibold">{seg.segment}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {seg.count.toLocaleString()} buyers ({seg.sharePct}%)
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-semibold">
                    {money(seg.totalSpendUsd)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Avg {money(seg.avgSpendUsd)}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">
              Market Basket &amp; Cross-Org Affinity
            </CardTitle>
            <CardDescription>
              Co-occurrence rules across order items and shared buyer emails
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {intel?.audienceHealth &&
              intel.audienceHealth.crossOrgOverlapCount === 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                  Zero verified buyer overlap detected between Manga and
                  Merchandise storefronts — cross-store bundle promotions are an
                  untapped growth channel.
                </div>
              )}
            {basketRules.slice(0, 4).map((rule) => (
              <div
                key={`${rule.antecedent}-${rule.consequent}`}
                className="rounded-lg border p-2.5 space-y-1"
              >
                <div className="font-medium">
                  {rule.antecedent} → {rule.consequent}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Support {rule.supportPct}% • Confidence {rule.confidencePct}%
                  • Lift {rule.lift}x
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* 4. Prescriptive Owner Moves */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Prescriptive Owner Decisions ({snapshot.decisions.length})
          </CardTitle>
          <CardDescription>
            Approve or dismiss actions synthesized from profitability, supplier
            risk, and engagement data
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {statusMessage && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {snapshot.decisions.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {d.category}
                      </Badge>
                      <Badge
                        variant={
                          d.status === "approved"
                            ? "secondary"
                            : d.status === "dismissed"
                              ? "outline"
                              : "default"
                        }
                        className="text-[10px] uppercase"
                      >
                        {d.status}
                      </Badge>
                    </div>
                    <h3 className="font-semibold text-sm mt-1.5">{d.title}</h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {d.status !== "approved" && (
                      <Button
                        size="sm"
                        variant="default"
                        className="h-7 text-xs gap-1"
                        disabled={busyId === d.id}
                        onClick={() => handleDecision(d, "approved")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                    )}
                    {d.status !== "dismissed" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs gap-1"
                        disabled={busyId === d.id}
                        onClick={() => handleDecision(d, "dismissed")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Dismiss
                      </Button>
                    )}
                  </div>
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
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
