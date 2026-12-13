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
import { summarizeGalaxyFacts } from "@/lib/dw/olap";
import { Download, Printer } from "lucide-react";
import { useState } from "react";

type ReportTab =
  | "consolidated"
  | "marts"
  | "descriptive"
  | "predictive"
  | "prescriptive";

export default function ReportsPage() {
  const { snapshot, money, currency } = useWorkspace();
  const [tab, setTab] = useState<ReportTab>("consolidated");
  const summary = summarizeGalaxyFacts(
    snapshot.transactions,
    snapshot.engagementFacts,
    snapshot.subscriptionFacts,
  );

  const seriesSales = Array.from(
    snapshot.transactions.reduce((map, t) => {
      map.set(t.titleName, (map.get(t.titleName) ?? 0) + t.totalAmountUsd);
      return map;
    }, new Map<string, number>()),
  ).map(([label, value]) => ({ label, value: Number(value.toFixed(2)) }));

  const exportConsolidatedCsv = () => {
    const header = ["Organization", "Code", "Products", "Sales_USD", "Subs_MRR_USD"];
    const rows = snapshot.organizations.map((org) => {
      const prods = snapshot.products.filter((p) => p.orgSlug === org.slug).length;
      const sales = snapshot.transactions
        .filter((t) => t.orgSlug === org.slug)
        .reduce((s, t) => s + t.totalAmountUsd, 0);
      const subs = snapshot.subscriptionFacts
        .filter((f) => f.orgSlug === org.slug)
        .reduce((s, f) => s + f.mrrUsd, 0);
      return [org.name, org.code, prods, sales.toFixed(2), subs.toFixed(2)];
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

  const animeCount = snapshot.products.filter(
    (p) => p.orgSlug === "anime",
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Consolidated &amp; Organization BI Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Executive Scorecards, Department Mart Reports grounded in live
            schemas, and Descriptive / Predictive / Prescriptive BI.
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
            ["consolidated", "Consolidated Report"],
            ["marts", "Org Mart Summaries"],
            ["descriptive", "Descriptive BI"],
            ["predictive", "Predictive BI"],
            ["prescriptive", "Prescriptive BI"],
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
                Company-Wide Financial &amp; Engagement Scorecard
              </CardTitle>
              <CardDescription>
                Display Currency: {currency} (1 USD ={" "}
                {snapshot.settings.usdToPhpRate} PHP)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Organization</th>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Catalog Items</th>
                      <th className="py-2 pr-3">Sales Revenue</th>
                      <th className="py-2 pr-3">Anime Sub MRR</th>
                      <th className="py-2 text-right">Combined Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.organizations.map((org) => {
                      const prods = snapshot.products.filter(
                        (p) => p.orgSlug === org.slug,
                      ).length;
                      const sales = snapshot.transactions
                        .filter((t) => t.orgSlug === org.slug)
                        .reduce((s, t) => s + t.totalAmountUsd, 0);
                      const subs = snapshot.subscriptionFacts
                        .filter((f) => f.orgSlug === org.slug)
                        .reduce((s, f) => s + f.mrrUsd, 0);
                      return (
                        <tr key={org.id} className="border-b last:border-0">
                          <td className="py-2.5 pr-3 font-medium">{org.name}</td>
                          <td className="py-2.5 pr-3 font-mono">{org.code}</td>
                          <td className="py-2.5 pr-3">{prods}</td>
                          <td className="py-2.5 pr-3">{money(sales)}</td>
                          <td className="py-2.5 pr-3">{money(subs)}</td>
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
                        {money(summary.salesRevUsd)}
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
              org: "ORG-A: Manga & Light Novel",
              title: "orders & analytics_history",
              metric: money(
                snapshot.transactions
                  .filter((t) => t.orgSlug === "manga")
                  .reduce((s, t) => s + t.totalAmountUsd, 0),
              ),
              detail: "Print & Digital product sales across Manga & LN",
              status: "Live Catalog",
            },
            {
              org: "ORG-A: Manga & Light Novel",
              title: "manga_series & chapters",
              metric: `${mangaChaptersTotal} Chapters`,
              detail: "Live serialized manga & light novel chapters indexed",
              status: "Live Connected",
            },
            {
              org: "ORG-B: Anime",
              title: "anime, genres & episodes",
              metric: `${animeCount} Titles (${summary.avgRating}/10)`,
              detail: "Live streaming catalog, episode counts & ratings",
              status: "Live Connected",
            },
            {
              org: "ORG-B: Anime",
              title: "subscriptions & payment_requests",
              metric: `${summary.activeSubs.toLocaleString()} Active`,
              detail: "Standard & Premium plan subscriptions + GCash/Maya",
              status: "RLS Guarded",
            },
            {
              org: "ORG-C: Merchandise (LOXADA ACM)",
              title: "products & series",
              metric: `${snapshot.products.filter((p) => p.orgSlug === "merchandise").length} Live SKUs`,
              detail: "Live Supabase product catalog & series breakdown",
              status: "Live Connected",
            },
            {
              org: "ORG-C: Merchandise (LOXADA ACM)",
              title: "product_variants & stock",
              metric: `${snapshot.variants.filter((v) => v.orgSlug === "merchandise" && v.stock <= v.reorderThreshold).length} Low-Stock`,
              detail: "Variants & reserved stock approaching reorder threshold",
              status: "Live Connected",
            },
          ].map((m) => (
            <Card key={m.title}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {m.title}
                  </Badge>
                  <Badge>{m.status}</Badge>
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
              Descriptive BI — What Happened (Revenue by IP / Series)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <BarChartSvg
              data={seriesSales}
              valueFormatter={(v) => money(v)}
              barColorClass="fill-indigo-500"
            />
          </CardContent>
        </Card>
      )}

      {tab === "predictive" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Predictive BI — What Is Likely to Happen (3-Month Projection)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ForecastLineChartSvg
              points={snapshot.mining.forecast}
              valueFormatter={(v) => money(v)}
            />
          </CardContent>
        </Card>
      )}

      {tab === "prescriptive" && (
        <div className="space-y-3">
          {snapshot.decisions.map((dec) => (
            <Card key={dec.id}>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-base">{dec.title}</CardTitle>
                <Badge className="capitalize">{dec.status}</Badge>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {dec.recommendationText}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
