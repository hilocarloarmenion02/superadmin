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
import { CheckCircle2, Database, GitBranch, Layers, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type SchemaView = "galaxy" | "star" | "snowflake" | "scd2";

export default function WarehousePage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [schemaView, setSchemaView] = useState<SchemaView>("galaxy");

  const latestRun = snapshot.etlRuns[0];
  const counts = snapshot.dwStats.tableCounts;

  const handleRunEtl = async () => {
    setRunning(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/etl/run", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg(
          `Completed ETL run: ${data.run.recordsExtracted} extracted, ${data.run.recordsLoaded} fact rows loaded into Star/Snowflake/Galaxy tables (Quality ${data.run.qualityScore}%).`,
        );
        router.refresh();
      } else {
        setStatusMsg(data.error || "Failed to execute ETL");
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-1.5">
            <Badge variant="secondary" className="text-[10px]">
              System &amp; Data Engineering Console
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            ETL Pipeline &amp; Central Data Warehouse
          </h1>
          <p className="text-sm text-muted-foreground">
            Technical workspace: extract from all 3 department Supabase connectors → Cleanse →
            Transform (Star, Snowflake &amp; SCD Type 2) → Load into Galaxy Facts.
          </p>
        </div>
        <Button onClick={handleRunEtl} disabled={running} className="gap-1.5">
          <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
          {running ? "Executing ETL..." : "Run Full ETL Sync"}
        </Button>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Reconciliation */}
      {latestRun && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Records Extracted / Loaded</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {latestRun.recordsExtracted} / {latestRun.recordsLoaded}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Data Quality Score</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {latestRun.qualityScore}%
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Reconciled Source vs DW</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {money(latestRun.reconciliation.warehouseLoadedUsd)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Live Merch SKUs Synced</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {latestRun.reconciliation.merchLiveProductsCount}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Interactive Star / Snowflake / Galaxy Explorer */}
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-500" />
              Interactive Star, Snowflake, Galaxy &amp; SCD2 Schema Explorer
            </CardTitle>
            <CardDescription>
              Live row counts and schema structure grounded strictly in the 3
              department schemas.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["galaxy", "Galaxy (4 Facts)"],
                ["star", "Star Core"],
                ["snowflake", "Snowflake Hierarchy"],
                ["scd2", "SCD Type 2 History"],
              ] as [SchemaView, string][]
            ).map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={schemaView === key ? "default" : "outline"}
                onClick={() => setSchemaView(key)}
              >
                {label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {schemaView === "galaxy" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    name: "fact_sales",
                    grain: "1 row / order or payment request",
                    orgs: "Manga + Anime + Merch",
                    dims: "dim_org, dim_user, dim_title, dim_product, dim_time",
                  },
                  {
                    name: "fact_subs",
                    grain: "1 row / subscription tier",
                    orgs: "Anime Only",
                    dims: "dim_org, dim_user, dim_time",
                  },
                  {
                    name: "fact_inventory_snapshot",
                    grain: "1 row / product / day",
                    orgs: "Manga + Merch",
                    dims: "dim_org, dim_product, dim_supplier, dim_time",
                  },
                  {
                    name: "fact_engagement",
                    grain: "1 row / title engagement",
                    orgs: "Manga + Anime",
                    dims: "dim_org, dim_title, dim_category, dim_time",
                  },
                ].map((f) => (
                  <div
                    key={f.name}
                    className="rounded-lg border p-3.5 bg-muted/20 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {f.name}
                      </span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {counts[f.name] ?? 0} rows
                      </Badge>
                    </div>
                    <div className="text-[11px] font-medium">{f.orgs}</div>
                    <div className="text-[11px] text-muted-foreground">
                      Grain: {f.grain}
                    </div>
                    <div className="text-[10px] text-muted-foreground pt-1 border-t">
                      FKs: {f.dims}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-xs text-muted-foreground rounded-md border p-3 bg-muted/30">
                <strong>Conformed Dimensions Shared Across Constellation:</strong>{" "}
                <code>dim_organization</code> ({counts.dim_organization ?? 0}),{" "}
                <code>dim_time</code> ({counts.dim_time ?? 0}),{" "}
                <code>dim_user</code> ({counts.dim_user ?? 0}),{" "}
                <code>dim_category</code> ({counts.dim_category ?? 0}),{" "}
                <code>dim_title</code> ({counts.dim_title ?? 0}),{" "}
                <code>dim_product</code> ({counts.dim_product ?? 0}),{" "}
                <code>dim_supplier</code> ({counts.dim_supplier ?? 0}).
              </div>
            </div>
          )}

          {schemaView === "star" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center text-xs">
              <div className="space-y-2">
                {[
                  ["dim_organization", "org_key (PK), org_slug, org_name, pipeline_stage"],
                  ["dim_user", "user_key (PK), external_user_id, rfm_segment, account_type"],
                ].map(([n, cols]) => (
                  <div key={n} className="rounded-md border p-3">
                    <div className="flex justify-between font-mono font-bold">
                      <span>{n}</span>
                      <span>{counts[n] ?? 0} rows</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">{cols}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border-2 border-indigo-500/40 bg-indigo-500/5 p-4 text-center space-y-1.5">
                <Badge>Star Center Fact</Badge>
                <div className="font-mono text-sm font-bold">fact_sales</div>
                <div className="text-[11px] text-muted-foreground">
                  quantity, unit_price, total_amount, subsystem
                </div>
                <div className="font-mono text-xs font-semibold pt-1">
                  {counts.fact_sales ?? 0} rows
                </div>
              </div>
              <div className="space-y-2">
                {[
                  ["dim_time", "time_id (PK), full_date, month, quarter, year"],
                  ["dim_product", "product_key (PK), natural_product_id, unit_price, is_current"],
                ].map(([n, cols]) => (
                  <div key={n} className="rounded-md border p-3">
                    <div className="flex justify-between font-mono font-bold">
                      <span>{n}</span>
                      <span>{counts[n] ?? 0} rows</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">{cols}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {schemaView === "snowflake" && (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border p-4 bg-muted/20 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="space-y-3 min-w-[220px]">
                  <div className="rounded-md border bg-card p-3">
                    <div className="flex justify-between font-mono font-bold">
                      <span>dim_title (Parent)</span>
                      <Badge variant="outline">{counts.dim_title ?? 0}</Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      title_key (PK), title_slug, title_name, title_type
                    </div>
                  </div>
                  <div className="rounded-md border bg-card p-3">
                    <div className="flex justify-between font-mono font-bold">
                      <span>dim_category (Parent)</span>
                      <Badge variant="outline">{counts.dim_category ?? 0}</Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      category_key (PK), category_name, source_domain
                    </div>
                  </div>
                </div>
                <GitBranch className="h-5 w-5 text-indigo-500 shrink-0" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                  <div className="rounded-md border bg-card p-3">
                    <div className="flex justify-between font-mono font-bold">
                      <span>dim_product (Child + SCD2)</span>
                      <Badge variant="outline">{counts.dim_product ?? 0}</Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      product_key (PK), title_key (FK), category_key (FK), unit_price, is_current
                    </div>
                  </div>
                  <div className="rounded-md border bg-card p-3">
                    <div className="flex justify-between font-mono font-bold">
                      <span>dim_supplier</span>
                      <Badge variant="outline">{counts.dim_supplier ?? 0}</Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      supplier_key (PK), org_key (FK), supplier_name, status
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {schemaView === "scd2" && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Surrogate Key</th>
                    <th className="py-2 pr-3">Natural ID</th>
                    <th className="py-2 pr-3">Product Name</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Unit Price</th>
                    <th className="py-2 pr-3">Effective From</th>
                    <th className="py-2 pr-3">Effective To</th>
                    <th className="py-2 text-right">Current</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.dwStats.scdHistory.map((row) => (
                    <tr key={row.productKey} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">#{row.productKey}</td>
                      <td className="py-2 pr-3 font-mono">{row.naturalProductId}</td>
                      <td className="py-2 pr-3 font-medium">{row.productName}</td>
                      <td className="py-2 pr-3">{row.category}</td>
                      <td className="py-2 pr-3">{money(row.unitPriceUsd)}</td>
                      <td className="py-2 pr-3 font-mono text-muted-foreground">
                        {row.effectiveFrom.slice(0, 10)}
                      </td>
                      <td className="py-2 pr-3 font-mono text-muted-foreground">
                        {row.effectiveTo ? row.effectiveTo.slice(0, 10) : "—"}
                      </td>
                      <td className="py-2 text-right">
                        <Badge variant={row.isCurrent ? "default" : "secondary"}>
                          {row.isCurrent ? "Current" : "Historical"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Data Quality Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            ETL Data Quality &amp; Validation Logs
          </CardTitle>
          <CardDescription>
            Automated cleansing, currency normalization, and connector access checks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Org</th>
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Rule</th>
                  <th className="py-2 pr-3">Table</th>
                  <th className="py-2 pr-3">Rows</th>
                  <th className="py-2">Message</th>
                </tr>
              </thead>
              <tbody>
                {(latestRun?.logs ?? []).map((log) => (
                  <tr key={log.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3 uppercase font-mono">
                      {log.organizationSlug}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          log.severity === "error"
                            ? "secondary"
                            : log.severity === "warning"
                              ? "outline"
                              : "default"
                        }
                      >
                        {log.severity}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{log.ruleName}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {log.affectedTable}
                    </td>
                    <td className="py-2.5 pr-3">{log.recordsAffected}</td>
                    <td className="py-2.5">{log.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Dimension & Fact Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Database className="h-4 w-4 text-indigo-500" />
              Snowflake &amp; Conformed Dimensions (7 Tables)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {[
              ["dim_organization", "Conformed org registry (ORG-A, ORG-B, ORG-C)"],
              ["dim_time", "Calendar hierarchy (date → month → quarter → year)"],
              ["dim_user", "Conformed customer accounts + RFM cluster"],
              ["dim_category", "Snowflake Parent (Manga categories, Anime genres, Merch categories)"],
              ["dim_title", "Snowflake Parent IP dimension (Manga series, Anime titles, Merch series)"],
              ["dim_product", "Snowflake Child (title_key, category_key) + SCD Type 2"],
              ["dim_supplier", "Suppliers from Manga suppliers & Merch supplier_registry"],
            ].map(([name, desc]) => (
              <div
                key={name}
                className="flex items-center justify-between border-b pb-1.5 last:border-0 gap-2"
              >
                <span className="font-mono font-semibold">{name}</span>
                <span className="text-muted-foreground text-right flex-1">{desc}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {counts[name] ?? 0}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-500" />
              Galaxy Schema Fact Constellation (4 Tables)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {[
              ["fact_sales", "Orders & payment requests (Manga + Anime + Merchandise)"],
              ["fact_subs", "Streaming subscription plans & MRR (Anime only)"],
              ["fact_inventory_snapshot", "Periodic physical/print stock (Manga + Merchandise)"],
              ["fact_engagement", "Series views/chapters/reviews (Manga) + ratings/episodes/favorites (Anime)"],
            ].map(([name, desc]) => (
              <div
                key={name}
                className="flex items-center justify-between border-b pb-1.5 last:border-0 gap-2"
              >
                <span className="font-mono font-semibold">{name}</span>
                <span className="text-muted-foreground text-right flex-1">{desc}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {counts[name] ?? 0}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* SQL Migration Guide */}
      <Card id="setup">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CheckCircle2
              className={`h-4 w-4 ${
                snapshot.schemaMigrated ? "text-emerald-500" : "text-amber-500"
              }`}
            />
            Supabase Database Migration Status:{" "}
            {snapshot.schemaMigrated ? "Active & Migrated" : "Pending Setup"}
          </CardTitle>
          <CardDescription>
            File path: <code>supabase/migrations/001_loxada_superadmin_dw.sql</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-2">
          <p>
            To initialize or update the Central DW &amp; Control Plane tables in
            your Superadmin Supabase project (
            <code>fvpnysacmpcuakzricml.supabase.co</code>), open{" "}
            <strong>Supabase Dashboard → SQL Editor</strong>, paste the contents
            of <code>supabase/migrations/001_loxada_superadmin_dw.sql</code>, and
            click <strong>Run</strong>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
