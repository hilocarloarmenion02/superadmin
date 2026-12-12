"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { BarChartSvg } from "@/components/loxada/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function OrganizationDashboardPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "merchandise";
  const { snapshot, money } = useWorkspace();

  const org = snapshot.organizations.find((o) => o.slug === slug);
  if (!org) {
    return (
      <div className="space-y-4">
        <Link href="/orgs">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back to Organizations
          </Button>
        </Link>
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Organization &ldquo;{slug}&rdquo; not found.
          </CardContent>
        </Card>
      </div>
    );
  }

  const orgProducts = snapshot.products.filter((p) => p.orgSlug === slug);
  const orgVariants = snapshot.variants.filter((v) => v.orgSlug === slug);
  const orgTransactions = snapshot.transactions.filter(
    (t) => t.orgSlug === slug,
  );
  const orgSubs = snapshot.subscriptionFacts.filter((s) => s.orgSlug === slug);
  const orgViews =
    slug === "anime" ? snapshot.watchFacts : [];

  const totalSalesUsd = orgTransactions.reduce(
    (s, t) => s + t.totalAmountUsd,
    0,
  );
  const totalSubsUsd = orgSubs.reduce((s, f) => s + f.mrrUsd, 0);
  const totalStock = orgProducts.reduce((s, p) => s + p.stockQty, 0);

  // Build chart series specific to this org
  const chartData =
    slug === "anime"
      ? orgViews.map((w) => ({
          label: `Ep ${w.episodeNumber}`,
          subLabel: `${w.completionPct}%`,
          value: w.viewCount,
        }))
      : Array.from(
          orgProducts.reduce((map, p) => {
            const k = p.seriesTitle || "Other";
            map.set(k, (map.get(k) ?? 0) + (slug === "merchandise" ? p.stockQty : p.priceUsd * 10));
            return map;
          }, new Map<string, number>()),
        )
          .slice(0, 7)
          .map(([label, value]) => ({ label, value }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link href="/orgs">
              <Button variant="ghost" size="sm" className="px-2">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Badge variant="outline" className="font-mono">
              {org.code}
            </Badge>
            <Badge
              variant={
                org.connector.adapterType === "merch_supabase"
                  ? "default"
                  : "secondary"
              }
            >
              {org.connector.adapterType === "merch_supabase"
                ? "Live Supabase Connected"
                : "Sandbox Adapter"}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{org.name}</h1>
          <p className="text-sm text-muted-foreground">{org.description}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={`/products/new?org=${org.slug}`}>
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" /> Add {org.code} Product
            </Button>
          </Link>
          <Link href="/reports">
            <Button size="sm" variant="outline">
              Org Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Org KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Organization Revenue</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {money(totalSalesUsd + totalSubsUsd)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Catalog Items</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {orgProducts.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {slug === "anime"
                ? "Avg Completion Rate"
                : "Tracked Stock Units"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {slug === "anime"
              ? `${(
                  orgViews.reduce((s, w) => s + w.completionPct, 0) /
                  Math.max(orgViews.length, 1)
                ).toFixed(1)}%`
              : totalStock.toLocaleString()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {slug === "anime" ? "Episode Views" : "Variants / Branches"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {slug === "anime"
              ? orgViews
                  .reduce((s, w) => s + w.viewCount, 0)
                  .toLocaleString()
              : orgVariants.length}
          </CardContent>
        </Card>
      </div>

      {/* Chart + Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {slug === "anime"
                ? "Episode Viewership & Completion"
                : slug === "merchandise"
                  ? "Live Stock by Series / IP"
                  : "Catalog Value Index by Series"}
            </CardTitle>
            <CardDescription>
              {slug === "merchandise"
                ? "Pulled directly from dpaxjgrdvdgjocavbbnp.supabase.co"
                : "Synced via Loxada Data Warehouse staging"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarChartSvg
              data={chartData}
              barColorClass={
                slug === "merchandise"
                  ? "fill-emerald-500"
                  : slug === "anime"
                    ? "fill-indigo-500"
                    : "fill-amber-500"
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Catalog Products</CardTitle>
            <CardDescription>
              Active items registered under {org.name}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Series</th>
                    <th className="py-2 pr-3">Price</th>
                    <th className="py-2 text-right">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {orgProducts.slice(0, 8).map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">
                        <Link
                          href={`/products/${encodeURIComponent(p.id)}/edit`}
                          className="hover:underline"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {p.seriesTitle}
                      </td>
                      <td className="py-2 pr-3">{money(p.priceUsd)}</td>
                      <td className="py-2 text-right font-mono">
                        {p.stockQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Transactions or Watch Facts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {slug === "anime"
              ? "Recent Anime Watch & Subscription Marts"
              : "Recent Organization Transactions"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {slug === "anime" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Title</th>
                    <th className="py-2 pr-3">Arc</th>
                    <th className="py-2 pr-3">Character</th>
                    <th className="py-2 pr-3">Ep #</th>
                    <th className="py-2 pr-3">Views</th>
                    <th className="py-2 text-right">Completion</th>
                  </tr>
                </thead>
                <tbody>
                  {orgViews.map((w) => (
                    <tr key={w.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{w.titleName}</td>
                      <td className="py-2 pr-3">{w.arcName}</td>
                      <td className="py-2 pr-3">{w.characterName}</td>
                      <td className="py-2 pr-3">{w.episodeNumber}</td>
                      <td className="py-2 pr-3">
                        {w.viewCount.toLocaleString()}
                      </td>
                      <td className="py-2 text-right font-semibold">
                        {w.completionPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">TX ID</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {orgTransactions.slice(0, 10).map((tx) => (
                    <tr key={tx.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">{tx.externalTxId}</td>
                      <td className="py-2 pr-3">{tx.customerName}</td>
                      <td className="py-2 pr-3">{tx.productName}</td>
                      <td className="py-2 pr-3">{tx.quantity}</td>
                      <td className="py-2 pr-3">
                        <Badge variant="outline">{tx.txStatus}</Badge>
                      </td>
                      <td className="py-2 text-right font-semibold">
                        {money(tx.totalAmountUsd)}
                      </td>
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
