"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Edit3, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

export default function ProductsPage() {
  const { snapshot, money } = useWorkspace();
  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(100);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return snapshot.products.filter((p) => {
      if (orgFilter !== "all" && p.orgSlug !== orgFilter) return false;
      if (statusFilter === "active" && !p.isActive) return false;
      if (statusFilter === "inactive" && p.isActive) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.seriesTitle.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.products, search, orgFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Catalog &amp; Titles
          </h1>
          <p className="text-sm text-muted-foreground">
            All products and streaming titles across Manga &amp; Light Novel, Anime, and Merchandise.
          </p>
        </div>
        <Link href="/products/new">
          <Button className="gap-1.5">
            <Plus className="h-4 w-4" /> Add Product
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Catalog Filters ({filtered.length} items)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by SKU, name, series, or category..."
                className="pl-9"
              />
            </div>
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Organizations</option>
              {snapshot.organizations.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.code} — {o.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2.5 pr-3">SKU</th>
                  <th className="py-2.5 pr-3">Product Name</th>
                  <th className="py-2.5 pr-3">Organization</th>
                  <th className="py-2.5 pr-3">Series / IP</th>
                  <th className="py-2.5 pr-3">Category</th>
                  <th className="py-2.5 pr-3">Source</th>
                  <th className="py-2.5 pr-3">Price</th>
                  <th className="py-2.5 pr-3">Stock</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, visibleCount).map((p) => {
                  const isLow =
                    p.reorderThreshold > 0 && p.stockQty <= p.reorderThreshold;
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 font-mono">{p.sku}</td>
                      <td className="py-2.5 pr-3 font-medium">{p.name}</td>
                      <td className="py-2.5 pr-3">{p.orgName}</td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {p.seriesTitle}
                      </td>
                      <td className="py-2.5 pr-3">{p.category}</td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            p.source === "live_supabase"
                              ? "default"
                              : "secondary"
                          }
                          className="text-[10px]"
                        >
                          {p.source === "live_supabase" ? "Synced" : "Pending Sync"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-medium">
                        {p.orgSlug === "anime" ? "Sub Tier" : money(p.priceUsd)}
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-mono ${
                          isLow
                            ? "text-amber-600 dark:text-amber-400 font-bold"
                            : ""
                        }`}
                      >
                        {p.orgSlug === "anime" ? "Streaming" : p.stockQty}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={p.isActive ? "outline" : "secondary"}>
                          {p.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <Link
                          href={`/products/${encodeURIComponent(p.id)}/edit`}
                        >
                          <Button size="sm" variant="ghost" className="h-7 px-2">
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > visibleCount && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Showing {Math.min(visibleCount, filtered.length)} of{" "}
                {filtered.length} catalog items
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setVisibleCount((v) => v + 100)}
                >
                  Show 100 more
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setVisibleCount(filtered.length)}
                >
                  Show all
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
