"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import {
  ForecastLineChartSvg,
  HorizontalRankBarSvg,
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
import { isRealizedTransaction, summarizeGalaxyFacts } from "@/lib/dw/olap";
import { Download, Printer } from "lucide-react";
import { useMemo, useState } from "react";

type ReportTab =
  | "consolidated"
  | "marts"
  | "descriptive"
  | "predictive"
  | "prescriptive";

export default function ReportsPage() {
  const { snapshot, money, currency } = useWorkspace();
  const [tab, setTab] = useState<ReportTab>("consolidated");
  const summary = useMemo(
    () =>
      summarizeGalaxyFacts(
        snapshot.transactions,
        snapshot.engagementFacts,
        snapshot.subscriptionFacts,
      ),
    [snapshot.transactions, snapshot.engagementFacts, snapshot.subscriptionFacts],
  );

  const seriesSales = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of snapshot.transactions) {
      if (t.orgSlug === "anime" || !isRealizedTransaction(t)) continue;
      map.set(t.titleName, (map.get(t.titleName) ?? 0) + t.totalAmountUsd);
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [snapshot.transactions]);

  const exportConsolidatedCsv = () => {
    const header = [
      "Business_Unit",
      "Code",
      "Catalog_Items",
      "Realized_Sales_USD",
      "Cancelled_Items",
      "Subs_MRR_USD",
      "Combined_Revenue_USD",
    ];
    const rows = snapshot.organizations.map((org) => {
      const prods = snapshot.products.filter((p) => p.orgSlug === org.slug).length;
      const orgTxs = snapshot.transactions.filter((t) => t.orgSlug === org.slug);
      const sales =
        org.slug === "anime"
          ? 0
          : orgTxs
              .filter(isRealizedTransaction)
              .reduce((s, t) => s + t.totalAmountUsd, 0);
      const cancelled = orgTxs.filter((t) => !isRealizedTransaction(t)).length;
      const subs = snapshot.subscriptionFacts
        .filter((f) => f.orgSlug === org.slug)
        .reduce((s, f) => s + f.mrrUsd, 0);
      return [
        org.name,
        org.code,
        prods,
        sales.toFixed(2),
        cancelled,
        subs.toFixed(2),
        (sales + subs).toFixed(2),
      ];
    });
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `loxada-executive-report-${currency.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mangaChaptersTotal = snapshot.engagementFacts
    .filter((e) => e.orgSlug === "manga")
    .reduce((s, e) => s + e.episodeOrChapterCount, 0);
  const mangaFollowsTotal = snapshot.engagementFacts
    .filter((e) => e.orgSlug === "manga")
    .reduce((s, e) => s + e.followsOrFavorites, 0);

  const animeCount = snapshot.products.filter(
    (p) => p.orgSlug === "anime",
  ).length;
  const merchOutOfStock = snapshot.variants.filter(
    (v) => v.orgSlug === "merchandise" && v.stock <= 0,
  ).length;
  const merchCancelled = snapshot.transactions.filter(
    (t) => t.orgSlug === "merchandise" && !isRealizedTransaction(t),
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Executive Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Realized financial summaries, business-unit KPIs, top-10 series rankings, and printable exports.
          </p>
        </div>
        <div className="flex gap-2 no-print">
          <Button
            variant="outline"
            size="sm"
            onClick={exportConsolidatedCsv}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="h-4 w-4" /> Print / PDF
          </Button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2 no-print">
        {(
          [
            ["consolidated", "Company Summary"],
            ["marts", "By Business Unit"],
            ["descriptive", "Top 10 Series"],
            ["predictive", "Revenue Outlook"],
            ["prescriptive", "Action Plan"],
          ] as [ReportTab, string][]
        ).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? "default" : "outline"}
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "consolidated" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Company-Wide Financial &amp; Fulfillment Summary
              </CardTitle>
              <CardDescription>
                Display Currency: {currency} (1 USD ={" "}
                {snapshot.settings.usdToPhpRate} PHP) • Excludes cancelled &amp; failed orders from Realized Revenue
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Business Unit</th>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Catalog Items</th>
                      <th className="py-2 pr-3">Realized Store Sales</th>
                      <th className="py-2 pr-3">Cancelled / Rejected</th>
                      <th className="py-2 pr-3">Subscriptions (MRR)</th>
                      <th className="py-2 text-right">Combined Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.organizations.map((org) => {
                      const prods = snapshot.products.filter(
                        (p) => p.orgSlug === org.slug,
                      ).length;
                      const orgTxs = snapshot.transactions.filter(
                        (t) => t.orgSlug === org.slug,
                      );
                      const sales =
                        org.slug === "anime"
                          ? 0
                          : orgTxs
                              .filter(isRealizedTransaction)
                              .reduce((s, t) => s + t.totalAmountUsd, 0);
                      const cancelledCount = orgTxs.filter(
                        (t) => !isRealizedTransaction(t),
                      ).length;
                      const subs = snapshot.subscriptionFacts
                        .filter((f) => f.orgSlug === org.slug)
                        .reduce((s, f) => s + f.mrrUsd, 0);
                      return (
                        <tr key={org.id} className="border-b last:border-0">
                          <td className="py-2.5 pr-3 font-medium">{org.name}</td>
                          <td className="py-2.5 pr-3 font-mono">{org.code}</td>
                          <td className="py-2.5 pr-3">{prods.toLocaleString()}</td>
                          <td className="py-2.5 pr-3">
                            {org.slug === "anime" ? "—" : money(sales)}
                          </td>
                          <td className="py-2.5 pr-3 text-muted-foreground">
                            {cancelledCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-3">
                            {org.slug === "anime" ? money(subs) : "—"}
                          </td>
                          <td className="py-2.5 text-right font-bold">
                            {money(sales + subs)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t font-bold">
                      <td className="py-2.5 pr-3" colSpan={3}>
                        Grand Total
                      </td>
                      <td className="py-2.5 pr-3">
                        {money(summary.storeSalesRevUsd)}
                      </td>
                      <td className="py-2.5 pr-3">
                        {summary.cancelledCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3">{money(summary.subMrrUsd)}</td>
                      <td className="py-2.5 text-right">
                        {money(summary.combinedRevenueUsd)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "marts" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              org: "Manga & Light Novel",
              title: "Print & Digital Sales",
              metric: money(
                snapshot.transactions
                  .filter(
                    (t) => t.orgSlug === "manga" && isRealizedTransaction(t),
                  )
                  .reduce((s, t) => s + t.totalAmountUsd, 0),
              ),
              detail:
                summary.grossMarginPct !== null
                  ? `Estimated ${summary.grossMarginPct}% gross margin across paid orders`
                  : "Completed book and digital edition orders",
              status: "Connected",
            },
            {
              org: "Manga & Light Novel",
              title: "Series, Chapters & Follows",
              metric: `${mangaFollowsTotal.toLocaleString()} Follows`,
              detail: `${mangaChaptersTotal} published manga & light novel chapters`,
              status: "Live Catalog",
            },
            {
              org: "Anime Streaming",
              title: "Streaming Library",
              metric: `${animeCount} Titles (${summary.avgRating}/10)`,
              detail: "Active titles, genres, and episode counts",
              status: "Live Catalog",
            },
            {
              org: "Anime Streaming",
              title: "Subscriptions & Payments",
              metric: `${summary.activeSubs.toLocaleString()} Active (${summary.paidActiveSubs} Paid)`,
              detail: `${money(summary.subMrrUsd)}/mo recurring • ${summary.pendingAnimePaymentsCount} payment pending review`,
              status: summary.pendingAnimePaymentsCount > 0 ? "Needs Review" : "Active",
            },
            {
              org: "Merchandise (LOXADA ACM)",
              title: "Merchandise Store Health",
              metric: `${snapshot.products.filter((p) => p.orgSlug === "merchandise").length.toLocaleString()} Products`,
              detail: `${merchCancelled.toLocaleString()} cancelled order items across storefront`,
              status: "Live Catalog",
            },
            {
              org: "Merchandise (LOXADA ACM)",
              title: "Size & Variant Stock",
              metric: `${merchOutOfStock} Stockouts`,
              detail: `${snapshot.variants.filter((v) => v.orgSlug === "merchandise" && v.stock > 0 && v.stock <= v.reorderThreshold).length} low-stock size variants needing restock`,
              status: merchOutOfStock > 0 ? "Alert" : "Healthy",
            },
          ].map((m) => (
            <Card key={m.title}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-[10px]">
                    {m.title}
                  </Badge>
                  <Badge variant="secondary">{m.status}</Badge>
                </div>
                <CardDescription className="pt-1">{m.org}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold">{m.metric}</div>
                <p className="text-xs text-muted-foreground mt-1">{m.detail}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === "descriptive" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Top 10 Series &amp; Titles by Realized Revenue
            </CardTitle>
            <CardDescription>
              Ranked across Manga &amp; Merchandise fulfilled orders
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HorizontalRankBarSvg
              data={seriesSales}
              valueFormatter={(v) => money(v)}
              barColorClass="bg-indigo-500"
            />
          </CardContent>
        </Card>
      )}

      {tab === "predictive" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              3-Month Revenue Outlook
            </CardTitle>
          </CardHeader>
          <CardContent>
            {snapshot.mining.forecast.length === 0 ? (
              <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                No sales or subscription history available yet to calculate a 3-month outlook.
              </div>
            ) : (
              <ForecastLineChartSvg
                points={snapshot.mining.forecast}
                valueFormatter={(v) => money(v)}
              />
            )}
          </CardContent>
        </Card>
      )}

      {tab === "prescriptive" && (
        <div className="space-y-3">
          {snapshot.decisions.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-xs text-muted-foreground">
                No recommended actions recorded yet.
              </CardContent>
            </Card>
          ) : (
            snapshot.decisions.map((dec) => (
              <Card key={dec.id}>
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <CardTitle className="text-base">{dec.title}</CardTitle>
                  <Badge className="capitalize">{dec.status}</Badge>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {dec.recommendationText}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
