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
import { BRONZE_SCHEMA_REGISTRY } from "@/lib/connectors/bronze";
import { OrgSchemaDiscoveryReport } from "@/lib/connectors/schema-discovery";
import { CheckCircle2, Database, GitBranch, History, Layers, Radar, RefreshCw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type SchemaView = "galaxy" | "star" | "snowflake" | "scd2";
type BronzeSchemaKey = "src_manga" | "src_anime" | "src_merch";

export default function WarehousePage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [schemaView, setSchemaView] = useState<SchemaView>("galaxy");

  const [bronzeSchema, setBronzeSchema] = useState<BronzeSchemaKey>("src_merch");
  const [bronzeTable, setBronzeTable] = useState("products");
  const [bronzeViewMode, setBronzeViewMode] = useState<"rows" | "history">("rows");
  const [bronzeRows, setBronzeRows] = useState<Record<string, unknown>[]>([]);
  const [bronzeLoading, setBronzeLoading] = useState(false);
  const [bronzeErr, setBronzeErr] = useState<string | null>(null);
  const [bronzeSearch, setBronzeSearch] = useState("");
  const [bronzeOffset, setBronzeOffset] = useState(0);
  const BRONZE_LIMIT = 50;

  const [driftLoading, setDriftLoading] = useState(false);
  const [driftReports, setDriftReports] = useState<OrgSchemaDiscoveryReport[] | null>(null);
  const [driftErr, setDriftErr] = useState<string | null>(null);

  const handleScanLiveSchemas = async () => {
    setDriftLoading(true);
    setDriftErr(null);
    try {
      const res = await fetch("/api/warehouse/schema-drift");
      const data = await res.json();
      if (res.ok && data.ok) {
        setDriftReports(Array.isArray(data.reports) ? data.reports : []);
      } else {
        setDriftErr(data.error || "Unable to inspect live department schemas.");
      }
    } catch {
      setDriftErr("Network error while scanning department OpenAPI specs.");
    } finally {
      setDriftLoading(false);
    }
  };

  const loadBronzePreview = async (
    s: BronzeSchemaKey,
    t: string,
    mode: "rows" | "history",
    offset = 0,
    search = "",
  ) => {
    setBronzeLoading(true);
    setBronzeErr(null);
    try {
      const params = new URLSearchParams({
        schema: s,
        table: t,
        view: mode,
        offset: String(offset),
        limit: String(BRONZE_LIMIT),
      });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/warehouse/mirror?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data.ok) {
        setBronzeRows(Array.isArray(data.rows) ? data.rows : []);
      } else {
        setBronzeRows([]);
        setBronzeErr(data.error || "Unable to read mirrored table.");
      }
    } catch {
      setBronzeRows([]);
      setBronzeErr("Network error while loading mirrored table.");
    } finally {
      setBronzeLoading(false);
    }
  };

  useEffect(() => {
    if (snapshot.dwStats.bronzeMigrated) {
      void loadBronzePreview(
        bronzeSchema,
        bronzeTable,
        bronzeViewMode,
        bronzeOffset,
        bronzeSearch,
      );
    }
  }, [
    snapshot.dwStats.bronzeMigrated,
    bronzeSchema,
    bronzeTable,
    bronzeViewMode,
    bronzeOffset,
    bronzeSearch,
  ]);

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
              <CardDescription>Extracted / Saved to DW</CardDescription>
            </CardHeader>
            <CardContent className="text-xl font-bold">
              {latestRun.recordsExtracted.toLocaleString()} extracted •{" "}
              {latestRun.recordsLoaded.toLocaleString()} saved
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
              {latestRun.reconciliation.merchLiveProductsCount.toLocaleString()} SKUs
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

      {/* Bronze Full-Schema Mirror & Append-Only Change History */}
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-amber-500" />
              3-Department Full Schema Mirror &amp; Change Archive (Bronze Layer)
            </CardTitle>
            <CardDescription>
              Replicates all 63 source tables across <code>src_manga</code> (35),{" "}
              <code>src_anime</code> (9), and <code>src_merch</code> (19), plus
              append-only version snapshots in <code>dw_raw_change_history</code> (
              {snapshot.dwStats.bronzeHistoryCount} archived versions).
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["src_manga", "Manga (35 tables)"],
                ["src_anime", "Anime (9 tables)"],
                ["src_merch", "Merch (19 tables)"],
              ] as [BronzeSchemaKey, string][]
            ).map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={bronzeSchema === key ? "default" : "outline"}
                onClick={() => {
                  setBronzeSchema(key);
                  const firstTbl = BRONZE_SCHEMA_REGISTRY[key].tables[0]?.table || "";
                  setBronzeTable(firstTbl);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!snapshot.dwStats.bronzeMigrated ? (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-1">
              <div className="font-semibold">
                Bronze Mirror Migration Pending (`002_bronze_source_mirrors.sql`)
              </div>
              <p className="text-muted-foreground">
                Run <code>supabase/migrations/002_bronze_source_mirrors.sql</code> in
                Supabase SQL Editor, then click <strong>Run Full ETL Sync</strong> to
                populate all 63 mirrored tables and historical change logs.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {BRONZE_SCHEMA_REGISTRY[bronzeSchema].tables.map((t) => {
                    const stat = snapshot.dwStats.bronzeTables.find(
                      (b) =>
                        b.sourceSchema === bronzeSchema && b.tableName === t.table,
                    );
                    const count = stat?.rowCount ?? 0;
                    return (
                      <Button
                        key={t.table}
                        size="sm"
                        variant={bronzeTable === t.table ? "default" : "outline"}
                        className="h-7 px-2.5 text-[11px] font-mono gap-1.5"
                        onClick={() => {
                          setBronzeOffset(0);
                          setBronzeTable(t.table);
                        }}
                      >
                        <span>{t.table}</span>
                        <span className="opacity-75">({count})</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <div className="text-xs font-mono font-semibold">
                  {bronzeSchema}.{bronzeTable}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-56">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      value={bronzeSearch}
                      onChange={(e) => {
                        setBronzeOffset(0);
                        setBronzeSearch(e.target.value);
                      }}
                      placeholder={
                        bronzeViewMode === "history"
                          ? "Search record_pk..."
                          : "Filter mirrored rows..."
                      }
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant={bronzeViewMode === "rows" ? "default" : "outline"}
                    onClick={() => {
                      setBronzeOffset(0);
                      setBronzeViewMode("rows");
                    }}
                  >
                    Current Mirrored Rows
                  </Button>
                  <Button
                    size="sm"
                    variant={bronzeViewMode === "history" ? "default" : "outline"}
                    onClick={() => {
                      setBronzeOffset(0);
                      setBronzeViewMode("history");
                    }}
                  >
                    Historical Change Archive
                  </Button>
                </div>
              </div>

              {bronzeErr && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {bronzeErr}
                </div>
              )}

              {bronzeLoading ? (
                <p className="text-xs text-muted-foreground">Loading mirrored records...</p>
              ) : bronzeRows.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No mirrored rows stored for {bronzeSchema}.{bronzeTable} yet. Click{" "}
                  <strong>Run Full ETL Sync</strong> above to populate.
                </p>
              ) : (
                <>
                <div className="overflow-x-auto max-h-80 border rounded-md">
                  <table className="w-full text-[11px]">
                    <thead className="bg-muted/50 sticky top-0">
                      <tr className="border-b text-left text-muted-foreground">
                        {Object.keys(bronzeRows[0]).map((col) => (
                          <th key={col} className="py-2 px-2.5 font-mono whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bronzeRows.map((row, idx) => (
                        <tr key={idx} className="border-b last:border-0">
                          {Object.keys(bronzeRows[0]).map((col) => {
                            const val = row[col];
                            const text =
                              val === null || val === undefined
                                ? "—"
                                : typeof val === "object"
                                  ? JSON.stringify(val)
                                  : String(val);
                            return (
                              <td
                                key={col}
                                className="py-1.5 px-2.5 font-mono max-w-[260px] truncate"
                                title={text}
                              >
                                {text}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                  <span>
                    Showing rows {bronzeOffset + 1} – {bronzeOffset + bronzeRows.length}
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={bronzeOffset === 0 || bronzeLoading}
                      onClick={() =>
                        setBronzeOffset((o) => Math.max(0, o - BRONZE_LIMIT))
                      }
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={bronzeRows.length < BRONZE_LIMIT || bronzeLoading}
                      onClick={() => setBronzeOffset((o) => o + BRONZE_LIMIT)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Live OpenAPI Schema Discovery (Detects dept schema updates automatically) */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Radar className="h-4 w-4 text-sky-500" />
              Live API Schema Discovery (Auto-Detect Dept Changes)
            </CardTitle>
            <CardDescription>
              Queries each department&apos;s Supabase OpenAPI endpoint (<code>/rest/v1/</code>) directly to uncover new tables and columns even when schemas change without notice.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleScanLiveSchemas}
            disabled={driftLoading}
            className="gap-1.5 text-xs"
          >
            <Radar className={`h-3.5 w-3.5 ${driftLoading ? "animate-spin" : ""}`} />
            {driftLoading ? "Scanning APIs..." : "Scan Live Schemas"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {driftErr && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-destructive">
              {driftErr}
            </div>
          )}
          {driftReports ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {driftReports.map((rep) => (
                <div key={rep.schemaName} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{rep.schemaName}</span>
                    <Badge variant={rep.connected ? "outline" : "destructive"} className="text-[10px]">
                      {rep.connected
                        ? `${rep.liveTablesCount} live vs ${rep.registeredTablesCount} mirrored`
                        : "Offline"}
                    </Badge>
                  </div>
                  {rep.error ? (
                    <p className="text-destructive text-[11px]">{rep.error}</p>
                  ) : rep.newTables.length > 0 ? (
                    <div className="space-y-1">
                      <div className="font-medium text-amber-600 dark:text-amber-400">
                        +{rep.newTables.length} new table(s)/view(s) discovered:
                      </div>
                      <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1">
                        {rep.newTables.map((nt) => (
                          <Badge
                            key={nt.table}
                            variant="secondary"
                            className="font-mono text-[10px]"
                            title={nt.columns.join(", ")}
                          >
                            {nt.table} ({nt.columns.length} cols)
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      All {rep.liveTablesCount} live tables/views match the registered Bronze schema.
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">
              Click <strong>Scan Live Schemas</strong> to pull live table and column definitions from Manga, Anime, and Merchandise REST APIs.
            </p>
          )}
        </CardContent>
      </Card>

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
            Files: <code>supabase/migrations/001_loxada_superadmin_dw.sql</code> &amp;{" "}
            <code>supabase/migrations/002_bronze_source_mirrors.sql</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-2">
          <p>
            To initialize or update the Central DW, Bronze 3-schema mirrors, and
            append-only change archive in your Superadmin Supabase project (
            <code>fvpnysacmpcuakzricml.supabase.co</code>), open{" "}
            <strong>Supabase Dashboard → SQL Editor</strong>, run{" "}
            <code>001_loxada_superadmin_dw.sql</code> and{" "}
            <code>002_bronze_source_mirrors.sql</code>, and click{" "}
            <strong>Run Full ETL Sync</strong>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
