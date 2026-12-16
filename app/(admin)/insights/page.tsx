"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { ForecastLineChartSvg } from "@/components/loxada/charts";
import { AnalyticsVerdict } from "@/components/loxada/verdict-banner";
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
  Check,
  Copy,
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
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

  const ipGapVerdict = useMemo(() => {
    const cov = intel?.franchiseCoverage ?? [];
    if (cov.length === 0) {
      return {
        level: "watch" as const,
        headline: "Sync warehouse data to inspect cross-store series links",
        detail: "Once Manga, Anime, and Merchandise titles are extracted, missing cross-unit adaptations appear here.",
      };
    }
    const merchNoAnime = cov.find(
      (r) => r.merchRevenueUsd > 0 && r.animeEpisodes === 0,
    );
    const animeGap = cov.find(
      (r) => r.animeEpisodes > 0 && r.merchRevenueUsd < 50,
    );
    if (!merchNoAnime && !animeGap) {
      return {
        level: "good" as const,
        headline: "Top franchises show multi-division presence",
        detail: "Your leading IPs span both Merchandise sales and Anime streaming episodes.",
      };
    }
    return {
      level: "watch" as const,
      headline: `${cov.length} top IPs lack full cross-division monetization`,
      detail: `${merchNoAnime ? `${merchNoAnime.franchise} earns ${money(merchNoAnime.merchRevenueUsd)} in Merch with 0 Anime episodes. ` : ""}${animeGap ? `${animeGap.franchise} rates ${animeGap.animeRating.toFixed(1)}/10 on Anime with ${money(animeGap.merchRevenueUsd)} Merch sales.` : ""}`.trim(),
    };
  }, [intel?.franchiseCoverage, money]);

  const forecastVerdict = useMemo(() => {
    const actuals = forecastPoints.filter((p) => p.actualUsd !== null);
    const projs = forecastPoints.filter((p) => p.actualUsd === null);
    const lastActual = actuals[actuals.length - 1];
    const lastProj = projs[projs.length - 1];
    if (!lastActual || !lastProj) {
      return {
        level: "watch" as const,
        headline: "Not enough monthly points to project Q+1",
        detail: "At least 2 completed months of store orders are required.",
      };
    }
    const base = Math.max(lastActual.actualUsd ?? 0, 1);
    const pctDiff = Number(
      (((lastProj.projectedUsd - base) / base) * 100).toFixed(1),
    );
    return lastProj.projectedUsd >= (lastActual.actualUsd ?? 0)
      ? {
          level: "good" as const,
          headline: `Upward outlook: ${lastProj.period.replace(" (Proj)", "")} projected at ${money(lastProj.projectedUsd)} (+${pctDiff}% vs ${lastActual.period})`,
          detail: "Dashed blue line traces the linear trend across the last 12 months with an 8%–24% range band.",
        }
      : {
          level: "watch" as const,
          headline: `Post-spike cool-down expected: ${lastProj.period.replace(" (Proj)", "")} at ${money(lastProj.projectedUsd)} (${pctDiff}% vs ${lastActual.period})`,
          detail: "Recent promo peaks sit above baseline trend — run coordinated drops across Merch and Manga to sustain momentum.",
        };
  }, [forecastPoints, money]);

  const handleCopyBrief = async (decision: PrescriptiveDecision) => {
    const metricsText = Object.entries(decision.supportingMetrics || {})
      .map(([k, v]) => `- ${k}: ${String(v)}`)
      .join("\n");
    const brief = [
      `[LOXADA EXECUTIVE BRIEF -> ${decision.targetOrgSlug.toUpperCase()} TEAM]`,
      decision.title,
      "",
      decision.recommendationText,
      metricsText ? `\nSupporting Metrics:\n${metricsText}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(brief);
      setCopiedId(decision.id);
      setTimeout(() => setCopiedId((prev) => (prev === decision.id ? null : prev)), 2500);
    } catch {
      setStatusMessage("Copy to clipboard blocked by browser — copy text directly from card.");
    }
  };

  const handleDismiss = async (decision: PrescriptiveDecision) => {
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
          status: "dismissed",
        }),
      });
      if (res.ok) {
        setStatusMessage(`Hid suggestion: "${decision.title}".`);
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Business Insights, Forecasts &amp; Advice
        </h1>
        <p className="text-sm text-muted-foreground">
          Plain-language takeaways showing missed cross-brand opportunities,
          stock runout timing, price history, buyer loyalty tiers, and suggested
          moves for your department teams.
        </p>
      </div>

      {/* 1. Cross-Company Opportunities */}
      <Card>
        <CardHeader className="space-y-2.5">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-500" />
              Which Hit Titles Are Missing Merch or Anime?
            </CardTitle>
            <CardDescription>
              Matches top Manga &amp; Merchandise series across all three divisions to spot untapped revenue
            </CardDescription>
          </div>
          <AnalyticsVerdict {...ipGapVerdict} />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Title / Series</th>
                  <th className="py-2 pr-3">Manga Readers Following</th>
                  <th className="py-2 pr-3">Anime Episodes</th>
                  <th className="py-2 pr-3">Anime Rating</th>
                  <th className="py-2 pr-3">Merch Revenue</th>
                  <th className="py-2">Missed Opportunity</th>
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
                      <span className="inline-block rounded bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-700 dark:text-amber-300 select-none">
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

      {/* 2. Forecast + When Stock Runs Out */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6">
          <CardHeader className="space-y-2.5">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                3-Month Sales Forecast
              </CardTitle>
              <CardDescription>
                Estimates the next 3 months of sales based on past monthly trends
              </CardDescription>
            </div>
            <AnalyticsVerdict {...forecastVerdict} />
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
          <CardHeader className="space-y-2.5">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                When Will Fast-Selling Items Run Out?
              </CardTitle>
              <CardDescription>
                Estimates days left before zero stock based on recent daily sales speed
              </CardDescription>
            </div>
            <AnalyticsVerdict
              level={
                (intel?.stockoutRunway ?? []).some((r) => r.estDaysLeft <= 21)
                  ? "watch"
                  : "good"
              }
              headline={
                (intel?.stockoutRunway ?? []).length > 0
                  ? `${intel?.stockoutRunway.length} item(s) within 90-day sellout window`
                  : "No urgent sellouts expected soon"
              }
              detail={
                intel?.supplyHealth.avgSupplierLeadDays !== null &&
                intel?.supplyHealth.avgSupplierLeadDays !== undefined
                  ? `Items with 21 days or less left should be reordered early to cover supplier restock lead time (${intel.supplyHealth.avgSupplierLeadDays.toFixed(1)} days avg).`
                  : "Items with 21 days or less left should be reordered early before stock hits zero."
              }
            />
          </CardHeader>
          <CardContent>
            {intel?.stockoutRunway?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Size / Edition</th>
                      <th className="py-2 pr-3">On Hand</th>
                      <th className="py-2 pr-3">Sold / Day</th>
                      <th className="py-2 text-right">Days Left</th>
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
                          <span
                            className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-semibold select-none ${
                              row.estDaysLeft <= 21
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {row.estDaysLeft} days
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No tracked items are on pace to sell out within 90 days.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 3. Price History + Customer Loyalty Tiers + What Customers Buy Together */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-500" />
              Product Price Changes Over Time
            </CardTitle>
            <CardDescription>
              Automatically logs old vs. new prices whenever items are updated between warehouse syncs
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
                No price changes detected between warehouse syncs yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-500" />
              Customer Loyalty Tiers
            </CardTitle>
            <CardDescription>
              Groups buyers by how recently, often, and much they spend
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
              What Buyers Purchase Together
            </CardTitle>
            <CardDescription>
              Cross-store buyer overlap and frequent multi-item order pairs
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {intel?.audienceHealth &&
              intel.audienceHealth.crossOrgOverlapCount === 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                  0 shared buyers between Manga and Merchandise stores — fans of
                  your books are not yet buying merchandise.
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
                  Bought together in {rule.supportPct}% of orders •{" "}
                  {rule.confidencePct}% follow-through
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* 4. Read-Only Advisory Suggestions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Suggested Actions for Department Teams ({snapshot.decisions.length})
          </CardTitle>
          <CardDescription>
            Read-only executive suggestions — review and share with the corresponding department admins (no changes are pushed automatically to department databases)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {statusMessage && (
            <div className="rounded-lg border bg-muted p-3 text-xs text-muted-foreground">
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
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase select-none ${
                          d.id === "live-merch-cancellations"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {d.id === "live-merch-cancellations"
                          ? "Urgent Advice"
                          : "Suggested Move"}
                      </span>
                      <span className="text-[11px] text-muted-foreground capitalize">
                        Target: {d.targetOrgSlug} team
                      </span>
                    </div>
                    <h3 className="font-semibold text-sm mt-1.5">{d.title}</h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => handleCopyBrief(d)}
                    >
                      {copiedId === d.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          Copied Brief
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy Brief
                        </>
                      )}
                    </Button>
                    {d.status !== "dismissed" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs gap-1 text-muted-foreground"
                        disabled={busyId === d.id}
                        onClick={() => handleDismiss(d)}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Hide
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
