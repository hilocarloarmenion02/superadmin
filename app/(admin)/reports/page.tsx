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
            Executive Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Company-wide revenue scorecards, business-unit summaries, performance charts, and printable exports.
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
            ["descriptive", "Performance"],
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
                Company-Wide Financial Summary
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
                      <th className="py-2 pr-3">Business Unit</th>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Catalog Items</th>
                      <th className="py-2 pr-3">Store Sales</th>
                      <th className="py-2 pr-3">Subscriptions</th>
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
              org: "Manga & Light Novel",
              title: "Print & Digital Sales",
              metric: money(
                snapshot.transactions
                  .filter((t) => t.orgSlug === "manga")
                  .reduce((s, t) => s + t.totalAmountUsd, 0),
              ),
              detail: "Completed book and digital edition orders",
              status: "Connected",
            },
            {
              org: "Manga & Light Novel",
              title: "Series & Chapters",
              metric: `${mangaChaptersTotal} Chapters`,
              detail: "Published manga & light novel chapters",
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
              title: "Subscription Plans",
              metric: `${summary.activeSubs.toLocaleString()} Active`,
              detail: "Standard & Premium streaming memberships",
              status: "Protected",
            },
            {
              org: "Merchandise (LOXADA ACM)",
              title: "Merchandise Catalog",
              metric: `${snapshot.products.filter((p) => p.orgSlug === "merchandise").length} Products`,
              detail: "Active apparel and collectible listings",
              status: "Live Catalog",
            },
            {
              org: "Merchandise (LOXADA ACM)",
              title: "Size & Variant Stock",
              metric: `${snapshot.variants.filter((v) => v.orgSlug === "merchandise" && v.stock <= v.reorderThreshold).length} Low-Stock`,
              detail: "Size variants currently at or below reorder threshold",
              status: "Monitored",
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
              Revenue Performance by Series &amp; Title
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
