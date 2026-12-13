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
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Database,
  DollarSign,
  Layers,
  Package,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";

export default function AdminDashboardPage() {
  const { snapshot, money } = useWorkspace();
  const summary = summarizeGalaxyFacts(
    snapshot.transactions,
    snapshot.engagementFacts,
    snapshot.subscriptionFacts,
  );

  const merchProducts = snapshot.products.filter(
    (p) => p.orgSlug === "merchandise",
  );
  const merchStockValue = merchProducts.reduce(
    (s, p) => s + p.priceUsd * p.stockQty,
    0,
  );
  const lowStockItems = snapshot.products.filter(
    (p) => p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold,
  );

  const revenueByOrg = snapshot.organizations.map((org) => {
    const sales = snapshot.transactions
      .filter((t) => t.orgSlug === org.slug)
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const subs = snapshot.subscriptionFacts
      .filter((f) => f.orgSlug === org.slug)
      .reduce((s, f) => s + f.mrrUsd, 0);
    return {
      label: org.code,
      subLabel: org.name.split(" ")[0],
      value: Number((sales + subs).toFixed(2)),
    };
  });

  const pendingDecisions = snapshot.decisions.filter(
    (d) => d.status === "pending",
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Company Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Consolidated sales, subscriptions, inventory, and catalog performance for{" "}
            {snapshot.settings.companyName}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/olap">
            <Button variant="outline" size="sm">
              Sales Breakdown
            </Button>
          </Link>
          <Link href="/reports">
            <Button size="sm">View Reports</Button>
          </Link>
        </div>
      </div>

      {/* 4 KPI Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Total Revenue</CardDescription>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {money(summary.combinedRevenueUsd)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Store sales {money(summary.salesRevUsd)} + Anime plans{" "}
              {money(summary.subMrrUsd)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Active Anime Plans</CardDescription>
            <Users className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.activeSubs.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Active streaming subscriptions on Anime
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Catalog Activity &amp; Ratings</CardDescription>
            <Activity className="h-4 w-4 text-violet-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.totalEpisodesOrChapters.toLocaleString()} Eps / Chs
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Avg Rating {summary.avgRating}/10 •{" "}
              {summary.totalViews.toLocaleString()} Manga Views
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Merchandise Inventory Value</CardDescription>
            <Boxes className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{money(merchStockValue)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {merchProducts.length} active products •{" "}
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                {lowStockItems.length} low-stock alerts
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Loxada Business Units */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Your Business Units
              </CardTitle>
              <CardDescription>
                Live performance across Manga &amp; Light Novel, Anime Streaming, and Merchandise.
              </CardDescription>
            </div>
            <Link href="/orgs">
              <Button variant="ghost" size="sm" className="gap-1 text-xs">
                Connection Settings <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {snapshot.organizations.map((org) => {
              const orgProducts = snapshot.products.filter(
                (p) => p.orgSlug === org.slug,
              );
              const orgSales = snapshot.transactions
                .filter((t) => t.orgSlug === org.slug)
                .reduce((s, t) => s + t.totalAmountUsd, 0);
              const orgSubs = snapshot.subscriptionFacts
                .filter((f) => f.orgSlug === org.slug)
                .reduce((s, f) => s + f.mrrUsd, 0);
              const isLive = org.connector.hasKey;

              return (
                <Link
                  key={org.id}
                  href={`/orgs/${org.slug}`}
                  className="group rounded-lg border p-4 hover:border-primary/60 transition-colors bg-card flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {org.code}
                      </Badge>
                      <Badge
                        variant={isLive ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {isLive ? "Connected" : "Needs Setup"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 font-semibold group-hover:text-primary">
                      {org.slug === "manga" ? (
                        <Layers className="h-4 w-4 text-amber-500" />
                      ) : org.slug === "anime" ? (
                        <Activity className="h-4 w-4 text-indigo-500" />
                      ) : (
                        <Package className="h-4 w-4 text-emerald-500" />
                      )}
                      {org.name}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {org.description}
                    </p>
                  </div>
                  <div className="pt-2 border-t flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {orgProducts.length} catalog items
                    </span>
                    <span className="font-semibold">
                      {money(orgSales + orgSubs)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Revenue by Business Unit
            </CardTitle>
            <CardDescription>
              Combined store sales and Anime subscription revenue across your 3 businesses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarChartSvg
              data={revenueByOrg}
              valueFormatter={(v) => money(v)}
              barColorClass="fill-emerald-500"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Revenue Trend &amp; 3-Month Outlook
            </CardTitle>
            <CardDescription>
              Projected revenue trajectory based on recent monthly performance.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {snapshot.mining.forecast.length === 0 ? (
              <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                No revenue transactions or subscriptions available yet to project a trend.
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

      {/* Bottom Row: Recommended Actions + Data Freshness & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                Recommended Actions
              </CardTitle>
              <CardDescription>
                {pendingDecisions.length} pending action{pendingDecisions.length === 1 ? "" : "s"} to review
              </CardDescription>
            </div>
            <Link href="/insights">
              <Button variant="outline" size="sm">
                Review All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.decisions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No open recommendations right now.
              </p>
            ) : (
              snapshot.decisions.slice(0, 3).map((dec) => (
                <div
                  key={dec.id}
                  className="rounded-lg border p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-medium">{dec.title}</div>
                    <p className="text-xs text-muted-foreground">
                      {dec.recommendationText}
                    </p>
                  </div>
                  <Badge
                    variant={
                      dec.status === "approved"
                        ? "default"
                        : dec.status === "pending"
                          ? "secondary"
                          : "outline"
                    }
                    className="shrink-0 capitalize"
                  >
                    {dec.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-500" />
                Data Health &amp; Low-Stock Alerts
              </CardTitle>
              <CardDescription>
                Latest sync summary and items running low in inventory
              </CardDescription>
            </div>
            <Link href="/warehouse">
              <Button variant="outline" size="sm">
                System Health
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.etlRuns[0] && (
              <div className="rounded-lg border p-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>
                    Last Sync:{" "}
                    <strong>{snapshot.etlRuns[0].recordsLoaded} items</strong>{" "}
                    updated (
                    {snapshot.products.filter((p) => p.source === "live_supabase").length}{" "}
                    live catalog items)
                  </span>
                </div>
                <Badge variant="outline">
                  {snapshot.etlRuns[0].qualityScore}% Health
                </Badge>
              </div>
            )}

            {lowStockItems.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="rounded-lg border p-2.5 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span className="truncate font-medium">{item.name}</span>
                </div>
                <span className="text-amber-600 dark:text-amber-400 font-semibold shrink-0 ml-2">
                  {item.stockQty} left
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
