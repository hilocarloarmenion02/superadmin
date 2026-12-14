"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { HorizontalRankBarSvg } from "@/components/loxada/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isRealizedTransaction } from "@/lib/dw/olap";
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
            <ArrowLeft className="h-4 w-4" /> Back to Connections
          </Button>
        </Link>
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Business unit &ldquo;{slug}&rdquo; not found.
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
  const orgEngagement = snapshot.engagementFacts.filter(
    (e) => e.orgSlug === slug,
  );

  const realizedSalesUsd = orgTransactions
    .filter(isRealizedTransaction)
    .reduce((s, t) => s + t.totalAmountUsd, 0);
  const cancelledCount = orgTransactions.filter(
    (t) => !isRealizedTransaction(t),
  ).length;
  const totalSubsUsd = orgSubs.reduce((s, f) => s + f.mrrUsd, 0);
  const activeSubsCount = orgSubs.reduce((s, f) => s + f.activeCount, 0);
  const totalStock = orgProducts.reduce((s, p) => s + p.stockQty, 0);
  const isLive = org.connector.hasKey;

  const chartData =
    slug === "anime"
      ? [...orgEngagement]
          .sort((a, b) => b.rating - a.rating)
          .slice(0, 8)
          .map((e) => ({
            label: e.titleName,
            subLabel: `${e.episodeOrChapterCount} ep`,
            value: e.rating,
          }))
      : slug === "manga"
        ? [...orgEngagement]
            .sort((a, b) => b.followsOrFavorites - a.followsOrFavorites)
            .slice(0, 8)
            .map((e) => ({
              label: e.titleName,
              subLabel: `${e.episodeOrChapterCount} ch`,
              value: e.followsOrFavorites,
            }))
        : Array.from(
            orgTransactions
              .filter(isRealizedTransaction)
              .reduce((map, t) => {
                const k = t.titleName || "Other";
                map.set(k, (map.get(k) ?? 0) + t.totalAmountUsd);
                return map;
              }, new Map<string, number>()),
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([label, value]) => ({
              label,
              value: Number(value.toFixed(2)),
            }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="px-2">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Badge variant="outline" className="font-mono">
              {org.code}
            </Badge>
            <Badge variant={isLive ? "default" : "secondary"}>
              {isLive ? "Connected" : "Needs Setup"}
            </Badge>
            {org.status === "inactive" && (
              <Badge variant="outline" className="border-amber-500/40 text-amber-600">
                Inactive (Sync Paused)
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{org.name}</h1>
          <p className="text-sm text-muted-foreground">{org.description}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={`/products/new?org=${org.slug}`}>
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />{" "}
              {slug === "anime" ? "Add Anime Title" : `Add ${org.code} Item`}
            </Button>
          </Link>
          <Link href="/reports">
            <Button size="sm" variant="outline">
              Executive Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Org KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {slug === "anime"
                ? "Monthly Recurring Revenue (MRR)"
                : "Realized Store Revenue"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {money(slug === "anime" ? totalSubsUsd : realizedSalesUsd)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {slug === "anime"
                ? `${money(realizedSalesUsd)} collected via approved payments`
                : `${cancelledCount} cancelled / failed items excluded`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {slug === "anime"
                ? "Active Subscribers"
                : "Catalog Products"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {slug === "anime"
              ? activeSubsCount.toLocaleString()
              : orgProducts.length.toLocaleString()}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {slug === "anime"
                ? "Average Title Rating"
                : "Total Stock Units"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {slug === "anime"
              ? `${(
                  orgEngagement.reduce((s, e) => s + e.rating, 0) /
                  Math.max(orgEngagement.filter((e) => e.rating > 0).length, 1)
                ).toFixed(2)} / 10`
              : totalStock.toLocaleString()}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {slug === "anime"
                ? "Streaming Titles & Episodes"
                : slug === "manga"
                  ? "Series Follows"
                  : "Size Variants"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {slug === "anime"
              ? `${orgProducts.length} / ${orgEngagement.reduce((s, e) => s + e.episodeOrChapterCount, 0)} ep`
              : slug === "manga"
                ? orgEngagement
                    .reduce((s, e) => s + e.followsOrFavorites, 0)
                    .toLocaleString()
                : orgVariants.length.toLocaleString()}
          </CardContent>
        </Card>
      </div>

      {/* Anime Subscription Plans + Payment Requests */}
      {slug === "anime" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Subscription Cohorts by Plan
              </CardTitle>
              <CardDescription>
                Active streaming plans across Free, Standard, and Premium tiers
              </CardDescription>
            </CardHeader>
            <CardContent>
              {orgSubs.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No subscription records available yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-3">Plan Tier</th>
                        <th className="py-2 pr-3 text-right">Total</th>
                        <th className="py-2 pr-3 text-right">Active</th>
                        <th className="py-2 pr-3 text-right">Expiring (7d)</th>
                        <th className="py-2 text-right">Monthly MRR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orgSubs.map((s) => (
                        <tr key={s.id} className="border-b last:border-0">
                          <td className="py-2 pr-3 font-medium capitalize">
                            {s.subscriptionType}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">
                            {s.subscriptionCount}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">
                            {s.activeCount}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">
                            {s.expiringSoonCount ?? 0}
                          </td>
                          <td className="py-2 text-right font-semibold">
                            {money(s.mrrUsd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Payment Verification Queue
              </CardTitle>
              <CardDescription>
                Recent GCash, Maya, and bank-transfer subscription requests
              </CardDescription>
            </CardHeader>
            <CardContent>
              {orgTransactions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No payment requests recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-3">Reference</th>
                        <th className="py-2 pr-3">Plan</th>
                        <th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orgTransactions.slice(0, 10).map((tx) => (
                        <tr key={tx.id} className="border-b last:border-0">
                          <td className="py-2 pr-3 font-mono">
                            {tx.externalTxId}
                          </td>
                          <td className="py-2 pr-3 capitalize">{tx.titleName}</td>
                          <td className="py-2 pr-3 uppercase text-[10px]">
                            {tx.paymentMethod}
                          </td>
                          <td className="py-2 pr-3">
                            <Badge
                              variant={
                                tx.paymentStatus === "paid"
                                  ? "default"
                                  : tx.paymentStatus === "pending"
                                    ? "secondary"
                                    : "outline"
                              }
                              className="capitalize text-[10px]"
                            >
                              {tx.paymentStatus === "paid"
                                ? "approved"
                                : tx.paymentStatus === "failed"
                                  ? "rejected"
                                  : tx.paymentStatus}
                            </Badge>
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
      )}

      {/* Chart + Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {slug === "anime"
                ? "Top Rated Anime Titles"
                : slug === "manga"
                  ? "Most Followed Manga & LN Series"
                  : "Top Merchandise Series by Sales"}
            </CardTitle>
            <CardDescription>
              {isLive
                ? `Synced directly from ${org.name}`
                : "Waiting for connection setup"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HorizontalRankBarSvg
              data={chartData}
              valueFormatter={
                slug === "merchandise"
                  ? (v) => money(v)
                  : slug === "anime"
                    ? (v) => `${v}/10`
                    : (v) => `${v.toLocaleString()} follows`
              }
              barColorClass={
                slug === "merchandise"
                  ? "bg-emerald-500"
                  : slug === "anime"
                    ? "bg-indigo-500"
                    : "bg-amber-500"
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Catalog Highlights</CardTitle>
            <CardDescription>
              Active items synced under {org.name}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Category / Genre</th>
                    <th className="py-2 pr-3">Price / Tier</th>
                    <th className="py-2 text-right">
                      {slug === "anime" ? "Format" : "Stock"}
                    </th>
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
                        {p.category}
                      </td>
                      <td className="py-2 pr-3">
                        {slug === "anime" ? "Subscription" : money(p.priceUsd)}
                      </td>
                      <td className="py-2 text-right font-mono">
                        {slug === "anime" ? p.formatOrSize : p.stockQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {slug === "anime"
              ? "Anime Catalog Activity"
              : slug === "manga"
                ? "Recent Manga & Light Novel Orders"
                : "Recent Merchandise Orders"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {slug === "anime" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Anime Title</th>
                    <th className="py-2 pr-3">Episodes</th>
                    <th className="py-2 pr-3">Favorites</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {orgEngagement.map((e) => (
                    <tr key={e.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{e.titleName}</td>
                      <td className="py-2 pr-3">{e.episodeOrChapterCount}</td>
                      <td className="py-2 pr-3">
                        {e.followsOrFavorites.toLocaleString()}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant="outline">
                          {e.source === "live_supabase" ? "Live" : "Synced"}
                        </Badge>
                      </td>
                      <td className="py-2 text-right font-semibold">
                        {e.rating}/10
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
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {orgTransactions.slice(0, 12).map((tx) => (
                    <tr key={tx.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">{tx.externalTxId}</td>
                      <td className="py-2 pr-3">{tx.customerName}</td>
                      <td className="py-2 pr-3">{tx.productName}</td>
                      <td className="py-2 pr-3">{tx.quantity}</td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant={
                            tx.txStatus === "cancelled"
                              ? "secondary"
                              : "outline"
                          }
                        >
                          {tx.txStatus}
                        </Badge>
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
