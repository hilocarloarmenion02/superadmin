"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "••••";
  return `${local.slice(0, 2)}••••@${domain}`;
}

export default function CustomersPage() {
  const { snapshot, money } = useWorkspace();
  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("all");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [revealPii, setRevealPii] = useState(false);

  const piiMasked = snapshot.settings.piiMaskingEnabled && !revealPii;

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return snapshot.customers.filter((c) => {
      if (orgFilter !== "all" && c.primaryOrgSlug !== orgFilter) return false;
      if (segmentFilter !== "all" && c.rfmSegment !== segmentFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q) &&
        !c.accountType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.customers, search, orgFilter, segmentFilter]);

  const championsCount = snapshot.customers.filter(
    (c) => c.rfmSegment === "Champions",
  ).length;
  const avgSpend =
    snapshot.customers.reduce((s, c) => s + c.totalSpentUsd, 0) /
    Math.max(snapshot.customers.length, 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Customer Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Conformed customer directory (<code>dim_user</code>) with RFM
            segmentation &amp; Topic 8 PII governance.
          </p>
        </div>
        {snapshot.settings.piiMaskingEnabled && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRevealPii((v) => !v)}
            className="gap-1.5"
          >
            {revealPii ? (
              <>
                <EyeOff className="h-4 w-4" /> Mask PII
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" /> Reveal Emails
              </>
            )}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Conformed Customers</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {snapshot.customers.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Champions Segment (RFM)</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {championsCount}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average Lifetime Spend</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {money(avgSpend)}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base">
            Customer Directory ({filtered.length})
          </CardTitle>
          {piiMasked && (
            <Badge variant="outline" className="gap-1 text-[10px]">
              <ShieldCheck className="h-3 w-3 text-emerald-500" /> PII Masking
              Active
            </Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer name, email, or tier..."
                className="pl-9"
              />
            </div>
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All Primary Orgs</option>
              {snapshot.organizations.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.code} — {o.name}
                </option>
              ))}
            </select>
            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="all">All RFM Segments</option>
              <option value="Champions">Champions</option>
              <option value="Loyal">Loyal</option>
              <option value="Potential">Potential</option>
              <option value="At-Risk">At-Risk</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2.5 pr-3">Customer</th>
                  <th className="py-2.5 pr-3">Email</th>
                  <th className="py-2.5 pr-3">Primary Org</th>
                  <th className="py-2.5 pr-3">Account Tier</th>
                  <th className="py-2.5 pr-3">RFM Cluster</th>
                  <th className="py-2.5 pr-3">Orders</th>
                  <th className="py-2.5 text-right">Total Spent</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3 font-medium">{c.name}</td>
                    <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                      {piiMasked ? maskEmail(c.email) : c.email}
                    </td>
                    <td className="py-2.5 pr-3 uppercase text-[11px]">
                      {c.primaryOrgSlug}
                    </td>
                    <td className="py-2.5 pr-3">{c.accountType}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          c.rfmSegment === "Champions"
                            ? "default"
                            : c.rfmSegment === "At-Risk"
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {c.rfmSegment}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3">{c.totalOrders}</td>
                    <td className="py-2.5 text-right font-semibold">
                      {money(c.totalSpentUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
