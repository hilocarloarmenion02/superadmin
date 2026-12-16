import { maskSecret } from "@/lib/crypto";
import { runLoxadaEtlPipeline } from "@/lib/dw/etl";
import { computeWholeLoxadaIntelligence } from "@/lib/dw/intelligence";
import {
  computeAssociationRules,
  computeSalesForecast,
  generateLivePrescriptiveDecisions,
} from "@/lib/dw/mining";
import { loadSnapshotFromWarehouse } from "@/lib/dw/warehouse-reader";
import { createClient } from "@/lib/supabase/server";
import {
  AuditLogRecord,
  BronzeTableStat,
  EtlRunRecord,
  LoxadaWorkspaceSnapshot,
  OrganizationRecord,
  PrescriptiveDecision,
  StaffUserRecord,
  SystemSettings,
} from "@/lib/types";
import { cookies } from "next/headers";

const DEFAULT_SETTINGS: SystemSettings = {
  id: "global",
  companyName: "Loxada Entertainments",
  defaultCurrency: "PHP",
  usdToPhpRate: 58,
  etlSchedule: "daily_0200",
  dataRetentionDays: 365,
  piiMaskingEnabled: true,
  auditLoggingEnabled: true,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_ORGS: OrganizationRecord[] = [
  {
    id: "org-manga",
    slug: "manga",
    code: "ORG-A",
    name: "Manga & Light Novel",
    businessType: "Source Content (Digital & Print)",
    pipelineStage: 1,
    description:
      "Publishes manga & light novel products, print/digital editions, chapters, novel chapters, and reader reviews.",
    accentColor: "#d97706",
    status: "active",
    connector: {
      adapterType: "manga_supabase",
      supabaseUrl: process.env.MANGA_SUPABASE_URL || null,
      keyHint: maskSecret(process.env.MANGA_SUPABASE_KEY),
      hasKey: Boolean(process.env.MANGA_SUPABASE_KEY),
      writeEnabled: false,
      fieldMapping: {
        products_table: "products",
        variants_table: "product_variants",
        series_table: "manga_series",
        chapters_table: "chapters",
        novel_chapters_table: "novel_chapters",
        orders_table: "orders",
        order_items_table: "order_items",
      },
      lastSyncStatus: process.env.MANGA_SUPABASE_KEY
        ? "live_connected"
        : "not_configured",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    },
  },
  {
    id: "org-anime",
    slug: "anime",
    code: "ORG-B",
    name: "Anime",
    businessType: "Streaming Adaptation",
    pipelineStage: 2,
    description:
      "Streams episodic anime titles with genres, ratings, subscriptions, payment requests, and favorites.",
    accentColor: "#6366f1",
    status: "active",
    connector: {
      adapterType: "anime_supabase",
      supabaseUrl: process.env.ANIME_SUPABASE_URL || null,
      keyHint: maskSecret(process.env.ANIME_SUPABASE_KEY),
      hasKey: Boolean(process.env.ANIME_SUPABASE_KEY),
      writeEnabled: false,
      fieldMapping: {
        anime_table: "anime",
        episodes_table: "episodes",
        genres_table: "genres",
        anime_genres_table: "anime_genres",
        subscriptions_table: "subscriptions",
        payment_requests_table: "payment_requests",
        favorites_table: "favorites",
      },
      lastSyncStatus: process.env.ANIME_SUPABASE_KEY
        ? "live_connected"
        : "not_configured",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    },
  },
  {
    id: "org-merch",
    slug: "merchandise",
    code: "ORG-C",
    name: "Merchandise (LOXADA ACM)",
    businessType: "Physical Goods & Apparel E-Commerce",
    pipelineStage: 3,
    description:
      "Designs and fulfills anime-inspired apparel and collectibles via size variants, suppliers, and inventory control.",
    accentColor: "#10b981",
    status: "active",
    connector: {
      adapterType: "merch_supabase",
      supabaseUrl: process.env.MERCH_SUPABASE_URL || null,
      keyHint: maskSecret(process.env.MERCH_SUPABASE_KEY),
      hasKey: Boolean(process.env.MERCH_SUPABASE_KEY),
      writeEnabled: false,
      fieldMapping: {
        products_table: "products",
        variants_table: "product_variants",
        orders_table: "orders",
        order_items_table: "order_items",
        profiles_table: "profiles",
      },
      lastSyncStatus: process.env.MERCH_SUPABASE_KEY
        ? "live_connected"
        : "not_configured",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    },
  },
];

export interface DbOrgRow {
  id: string;
  slug: string;
  code: string;
  name: string;
  business_type: string;
  pipeline_stage: number;
  description: string | null;
  accent_color: string;
  status: string;
  org_connectors?:
    | {
        adapter_type?: string | null;
        supabase_url?: string | null;
        key_hint?: string | null;
        encrypted_api_key?: string | null;
        write_enabled?: boolean | null;
        field_mapping?: unknown;
        last_sync_status?: string | null;
        last_synced_at?: string | null;
        last_error?: string | null;
      }
    | Array<{
        adapter_type?: string | null;
        supabase_url?: string | null;
        key_hint?: string | null;
        encrypted_api_key?: string | null;
        write_enabled?: boolean | null;
        field_mapping?: unknown;
        last_sync_status?: string | null;
        last_synced_at?: string | null;
        last_error?: string | null;
      }>
    | null;
}

export function mapOrganizationRows(orgRows: DbOrgRow[]): OrganizationRecord[] {
  return orgRows.map((row) => {
    const connRaw = Array.isArray(row.org_connectors)
      ? row.org_connectors[0]
      : row.org_connectors;
    const isMerch = row.slug === "merchandise";
    const isAnime = row.slug === "anime";
    const isManga = row.slug === "manga";
    const envKey = isMerch
      ? process.env.MERCH_SUPABASE_KEY
      : isAnime
        ? process.env.ANIME_SUPABASE_KEY
        : isManga
          ? process.env.MANGA_SUPABASE_KEY
          : undefined;
    const envUrl = isMerch
      ? process.env.MERCH_SUPABASE_URL
      : isAnime
        ? process.env.ANIME_SUPABASE_URL
        : isManga
          ? process.env.MANGA_SUPABASE_URL
          : undefined;

    return {
      id: row.id,
      slug: row.slug,
      code: row.code,
      name: row.name,
      businessType: row.business_type,
      pipelineStage: row.pipeline_stage,
      description: row.description ?? "",
      accentColor: row.accent_color,
      status: row.status as "active" | "inactive",
      connector: {
        adapterType: ((connRaw?.adapter_type &&
          connRaw.adapter_type !== "sandbox"
          ? connRaw.adapter_type
          : null) ||
          (isMerch
            ? "merch_supabase"
            : isAnime
              ? "anime_supabase"
              : isManga
                ? "manga_supabase"
                : "custom_supabase")) as OrganizationRecord["connector"]["adapterType"],
        supabaseUrl: connRaw?.supabase_url || envUrl || null,
        keyHint:
          connRaw?.key_hint || (envKey ? maskSecret(envKey) : "Not Configured"),
        hasKey: Boolean(connRaw?.encrypted_api_key || envKey),
        writeEnabled: Boolean(connRaw?.write_enabled),
        fieldMapping:
          (connRaw?.field_mapping as Record<string, string>) || {},
        lastSyncStatus: connRaw?.last_sync_status || "never",
        lastSyncedAt: connRaw?.last_synced_at || null,
        lastError: connRaw?.last_error || null,
      },
    };
  });
}

export async function getWorkspaceSnapshot(): Promise<LoxadaWorkspaceSnapshot> {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  const authUser = userRes.user;

  let schemaMigrated = false;
  let settings: SystemSettings = DEFAULT_SETTINGS;
  let organizations: OrganizationRecord[] = DEFAULT_ORGS;
  let auditLogs: AuditLogRecord[] = [];
  let staffUsers: StaffUserRecord[] = [];
  let decisions: PrescriptiveDecision[] = [];
  let currentUser: LoxadaWorkspaceSnapshot["currentUser"] = authUser
    ? {
        id: authUser.id,
        email: authUser.email || "executive@loxada.com",
        fullName:
          (authUser.user_metadata?.full_name as string) ||
          (authUser.email ? authUser.email.split("@")[0] : "Executive Admin"),
        role: "superadmin",
      }
    : null;

  try {
    const { data: orgRows, error: orgErr } = await supabase
      .from("organizations")
      .select(
        "id, slug, code, name, business_type, pipeline_stage, description, accent_color, status, org_connectors(adapter_type, supabase_url, key_hint, encrypted_api_key, write_enabled, field_mapping, last_sync_status, last_synced_at, last_error)",
      )
      .order("pipeline_stage", { ascending: true });

    if (!orgErr && orgRows) {
      schemaMigrated = true;

      if (orgRows.length > 0) {
        organizations = mapOrganizationRows(orgRows as DbOrgRow[]);
      }

      const [settingsRes, profileRes, staffRes, auditRes, decRes] =
        await Promise.all([
          supabase
            .from("system_settings")
            .select("*")
            .eq("id", "global")
            .maybeSingle(),
          authUser
            ? supabase
                .from("superadmin_profiles")
                .select("*")
                .eq("id", authUser.id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          supabase
            .from("superadmin_profiles")
            .select("*")
            .order("created_at", { ascending: true }),
          supabase
            .from("admin_audit_logs")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(40),
          supabase.from("prescriptive_decisions").select("*"),
        ]);

      if (settingsRes.data) {
        const s = settingsRes.data;
        settings = {
          id: s.id,
          companyName: s.company_name,
          defaultCurrency: s.default_currency,
          usdToPhpRate: Number(s.usd_to_php_rate),
          etlSchedule: s.etl_schedule,
          dataRetentionDays: s.data_retention_days,
          piiMaskingEnabled: s.pii_masking_enabled,
          auditLoggingEnabled: s.audit_logging_enabled,
          updatedAt: s.updated_at,
        };
      }

      if (profileRes.data) {
        currentUser = {
          id: profileRes.data.id,
          email: profileRes.data.email,
          fullName: profileRes.data.full_name,
          role: profileRes.data.role,
        };
      }

      if (staffRes.data) {
        staffUsers = staffRes.data.map((u) => ({
          id: u.id,
          email: u.email,
          fullName: u.full_name,
          role: u.role,
          assignedOrgSlug: u.assigned_org_slug,
          status: u.status,
          createdAt: u.created_at,
        }));
      }

      if (auditRes.data) {
        auditLogs = auditRes.data.map((a) => ({
          id: a.id,
          actorEmail: a.actor_email || "system@loxada.com",
          action: a.action,
          entityType: a.entity_type,
          entityId: a.entity_id,
          organizationSlug: a.organization_slug,
          writeThroughApplied: Boolean(a.write_through_applied),
          details: (a.details as Record<string, unknown>) || {},
          createdAt: a.created_at,
        }));
      }

      const dbDecisionsMap = new Map<string, PrescriptiveDecision>();
      if (decRes.data && decRes.data.length > 0) {
        for (const d of decRes.data) {
          dbDecisionsMap.set(d.id, {
            id: d.id,
            title: d.title,
            category: d.category,
            targetOrgSlug: d.target_org_slug,
            supportingMetrics:
              (d.supporting_metrics as Record<string, string | number>) || {},
            recommendationText: d.recommendation_text,
            status: d.status,
            decidedAt: d.decided_at ?? undefined,
          });
        }
      }
      decisions = Array.from(dbDecisionsMap.values());
    }
  } catch {
    schemaMigrated = false;
  }

  const cookieStore = await cookies().catch(() => null);
  const requestedMode: "warehouse" | "live" =
    cookieStore?.get("loxada_data_mode")?.value === "live"
      ? "live"
      : "warehouse";

  const dwTableNames = [
    "dim_organization",
    "dim_time",
    "dim_user",
    "dim_category",
    "dim_title",
    "dim_product",
    "dim_supplier",
    "fact_sales",
    "fact_subs",
    "fact_inventory_snapshot",
    "fact_engagement",
  ] as const;

  const dbTableCounts: Record<string, number> = {};
  let bronzeMigrated = false;
  let bronzeTables: BronzeTableStat[] = [];
  let bronzeHistoryCount = 0;
  let recentChanges: { table: string; count: number }[] = [];
  let scdRowsRaw: Array<{
    product_key: number;
    natural_product_id: string;
    product_name: string;
    category: string;
    unit_price: number | string;
    effective_from: string;
    effective_to: string | null;
    is_current: boolean;
  }> = [];

  if (schemaMigrated) {
    try {
      const [countResults, scdRes, bronzeStatsRes, historyCountRes, recentHistRes] =
        await Promise.all([
          Promise.all(
            dwTableNames.map(async (tbl) => {
              const { count } = await supabase
                .from(tbl)
                .select("*", { count: "exact", head: true });
              return [tbl, count ?? 0] as const;
            }),
          ),
          supabase
            .from("dim_product")
            .select(
              "product_key, natural_product_id, product_name, category, unit_price, effective_from, effective_to, is_current",
            )
            .order("effective_from", { ascending: false })
            .limit(30),
          supabase.rpc("get_bronze_mirror_stats"),
          supabase
            .from("dw_raw_change_history")
            .select("*", { count: "exact", head: true }),
          supabase
            .from("dw_raw_change_history")
            .select("source_schema, table_name")
            .order("recorded_at", { ascending: false })
            .limit(200),
        ]);

      for (const [tbl, cnt] of countResults) {
        dbTableCounts[tbl] = cnt;
      }
      if (scdRes.data) scdRowsRaw = scdRes.data;
      if (!bronzeStatsRes.error && Array.isArray(bronzeStatsRes.data)) {
        bronzeMigrated = true;
        bronzeTables = bronzeStatsRes.data.map(
          (b: {
            source_schema: "src_manga" | "src_anime" | "src_merch";
            table_name: string;
            row_count: number;
          }) => ({
            sourceSchema: b.source_schema,
            tableName: b.table_name,
            rowCount: Number(b.row_count ?? 0),
          }),
        );
      }
      if (!historyCountRes.error && historyCountRes.count !== null) {
        bronzeHistoryCount = historyCountRes.count;
      }
      if (recentHistRes.data && recentHistRes.data.length > 0) {
        const chMap = new Map<string, number>();
        for (const h of recentHistRes.data) {
          const lbl = `${h.source_schema}.${h.table_name}`;
          chMap.set(lbl, (chMap.get(lbl) ?? 0) + 1);
        }
        recentChanges = Array.from(chMap.entries())
          .map(([table, count]) => ({ table, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 6);
      }
    } catch {
      // Ignore optional Bronze/DW stats read failures
    }
  }

  const dwAvailable =
    schemaMigrated &&
    bronzeMigrated &&
    (dbTableCounts.fact_sales ?? 0) > 0 &&
    (dbTableCounts.dim_product ?? 0) > 0;
  const activeMode: "warehouse" | "live" =
    requestedMode === "warehouse" && dwAvailable ? "warehouse" : "live";

  const warehouseData =
    activeMode === "warehouse"
      ? await loadSnapshotFromWarehouse(supabase, organizations)
      : null;

  const liveBundle =
    warehouseData === null || warehouseData.transactions.length === 0
      ? await runLoxadaEtlPipeline(organizations, "manual", false)
      : null;

  const effectiveMode: "warehouse" | "live" = liveBundle ? "live" : "warehouse";

  const baseData = liveBundle
    ? {
        products: liveBundle.products,
        variants: liveBundle.variants,
        transactions: liveBundle.transactions,
        customers: liveBundle.customers,
        engagementFacts: liveBundle.engagementFacts,
        subscriptionFacts: liveBundle.subscriptionFacts,
        ops: liveBundle.ops,
        suppliersCount: liveBundle.suppliersCount,
        merchSuppliersCount: liveBundle.merchSuppliersCount,
      }
    : {
        ...warehouseData!,
        suppliersCount: dbTableCounts.dim_supplier || 6,
      };

  const activeOrgSlugs = new Set(
    organizations.filter((o) => o.status !== "inactive").map((o) => o.slug),
  );

  let mergedProducts = baseData.products;
  if (schemaMigrated && effectiveMode === "live") {
    try {
      const { data: stgRows } = await supabase
        .from("stg_products")
        .select("*")
        .order("extracted_at", { ascending: false });
      if (stgRows && stgRows.length > 0) {
        const liveIds = new Set(
          mergedProducts.map((p) => `${p.orgSlug}:${p.externalId}`),
        );
        const orgNameMap = new Map(organizations.map((o) => [o.slug, o.name]));
        for (const row of stgRows) {
          if (!activeOrgSlugs.has(String(row.organization_slug))) continue;
          const k = `${row.organization_slug}:${row.external_product_id}`;
          if (!liveIds.has(k)) {
            mergedProducts = [
              {
                id: `${row.organization_slug}-${row.external_product_id}`,
                externalId: row.external_product_id,
                orgSlug: row.organization_slug,
                orgName:
                  orgNameMap.get(row.organization_slug) ||
                  row.organization_slug,
                sku: row.sku || row.external_product_id,
                name: row.name,
                seriesTitle: row.series_title || "Original IP",
                category: row.category || "General",
                formatOrSize: row.format_or_size || "Standard",
                priceUsd: Number(row.unit_price ?? 0),
                stockQty: Number(row.stock_qty ?? 0),
                reservedQty: Number(row.reserved_qty ?? 0),
                reorderThreshold: 12,
                isActive: Boolean(row.is_active),
                source: "staging",
                updatedAt: row.extracted_at,
              },
              ...mergedProducts,
            ];
          }
        }
      }
    } catch {
      // Ignore staging merge issues
    }
  }

  if (staffUsers.length === 0 && currentUser) {
    staffUsers = [
      {
        id: currentUser.id,
        email: currentUser.email,
        fullName: currentUser.fullName,
        role: "superadmin",
        assignedOrgSlug: null,
        status: "active",
        createdAt: new Date().toISOString(),
      },
    ];
  }

  const fallbackRun: EtlRunRecord = liveBundle?.run ?? {
    id: `dw-snapshot-${Date.now()}`,
    triggerMode: "manual",
    status: "completed",
    recordsExtracted: mergedProducts.length + baseData.transactions.length,
    recordsCleansed: 0,
    recordsLoaded: baseData.transactions.length,
    qualityScore: 100,
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    logs: [],
    reconciliation: {
      sourceTotalUsd: 0,
      warehouseLoadedUsd: 0,
      varianceUsd: 0,
      merchLiveProductsCount: mergedProducts.filter(
        (p) => p.orgSlug === "merchandise",
      ).length,
    },
  };

  let etlRuns: EtlRunRecord[] = [fallbackRun];
  if (schemaMigrated) {
    try {
      const { data: runRows } = await supabase
        .from("etl_runs")
        .select("*, etl_data_quality_logs(*)")
        .order("started_at", { ascending: false })
        .limit(10);
      if (runRows && runRows.length > 0) {
        etlRuns = runRows.map((r) => ({
          id: r.id,
          triggerMode: r.trigger_mode,
          status: r.status,
          recordsExtracted: r.records_extracted,
          recordsCleansed: r.records_cleansed,
          recordsLoaded: r.records_loaded,
          qualityScore: Number(r.quality_score),
          startedAt: r.started_at,
          finishedAt: r.finished_at || r.started_at,
          logs: Array.isArray(r.etl_data_quality_logs)
            ? r.etl_data_quality_logs.map((l: Record<string, unknown>) => ({
                id: String(l.id),
                organizationSlug: String(l.organization_slug),
                severity: l.severity as "info" | "warning" | "error",
                ruleName: String(l.rule_name),
                affectedTable: String(l.affected_table),
                recordsAffected: Number(l.records_affected ?? 0),
                message: String(l.message),
                createdAt: String(l.created_at),
              }))
            : [],
          reconciliation:
            (r.summary as LoxadaWorkspaceSnapshot["etlRuns"][0]["reconciliation"]) ||
            fallbackRun.reconciliation,
        }));
      }
    } catch {
      // keep fallback run
    }
  }

  const forecast = computeSalesForecast(
    baseData.transactions,
    baseData.subscriptionFacts,
  );
  const associationRules = computeAssociationRules(baseData.transactions);

  const tableCounts: Record<string, number> = {
    dim_organization: organizations.length,
    dim_time: new Set(
      baseData.transactions.map((t) => t.txDate.slice(0, 10)),
    ).size,
    dim_user: baseData.customers.length,
    dim_category: new Set(mergedProducts.map((p) => p.category)).size,
    dim_title: new Set(mergedProducts.map((p) => p.seriesTitle)).size,
    dim_product: mergedProducts.length,
    dim_supplier: baseData.suppliersCount,
    fact_sales: baseData.transactions.length,
    fact_subs: baseData.subscriptionFacts.length,
    fact_inventory_snapshot: mergedProducts.filter(
      (p) => p.orgSlug === "manga" || p.orgSlug === "merchandise",
    ).length,
    fact_engagement: baseData.engagementFacts.length,
  };
  for (const tbl of dwTableNames) {
    if ((dbTableCounts[tbl] ?? 0) > 0) tableCounts[tbl] = dbTableCounts[tbl];
  }

  const scdHistory: LoxadaWorkspaceSnapshot["dwStats"]["scdHistory"] =
    scdRowsRaw.length > 0
      ? scdRowsRaw.map((r) => ({
          productKey: r.product_key,
          naturalProductId: r.natural_product_id,
          productName: r.product_name,
          category: r.category,
          unitPriceUsd: Number(r.unit_price),
          effectiveFrom: r.effective_from,
          effectiveTo: r.effective_to,
          isCurrent: Boolean(r.is_current),
        }))
      : mergedProducts.slice(0, 8).map((p, idx) => ({
          productKey: idx + 1,
          naturalProductId: p.externalId,
          productName: p.name,
          category: p.category,
          unitPriceUsd: p.priceUsd,
          effectiveFrom: p.updatedAt,
          effectiveTo: null,
          isCurrent: true,
        }));

  const intelligence = computeWholeLoxadaIntelligence({
    dataMode: effectiveMode,
    dwAvailable,
    organizations,
    products: mergedProducts,
    variants: baseData.variants,
    transactions: baseData.transactions,
    customers: baseData.customers,
    engagementFacts: baseData.engagementFacts,
    subscriptionFacts: baseData.subscriptionFacts,
    ops: baseData.ops,
    scdHistory,
    bronzeHistoryCount,
    recentChanges,
    latestRunAt: etlRuns[0]?.finishedAt ?? null,
    merchSuppliersCount: baseData.merchSuppliersCount,
  });

  // Merge live threshold-generated decisions with any persisted user statuses (suppressing obsolete live-* rows)
  const liveGeneratedDecisions = generateLivePrescriptiveDecisions(
    baseData.variants,
    baseData.transactions,
    baseData.subscriptionFacts,
    baseData.engagementFacts,
    {
      products: mergedProducts,
      returnsRefunds: baseData.ops.returnsRefunds,
      supplierPos: baseData.ops.supplierPos,
      crossOrgOverlapCount: intelligence.audienceHealth.crossOrgOverlapCount,
    },
  );
  const savedDecisionById = new Map(decisions.map((d) => [d.id, d]));
  const mergedDecisions: PrescriptiveDecision[] = liveGeneratedDecisions.map(
    (liveDec) => {
      const saved = savedDecisionById.get(liveDec.id);
      if (!saved) return liveDec;
      return {
        ...liveDec,
        status: saved.status,
        decidedAt: saved.decidedAt,
      };
    },
  );
  for (const saved of decisions) {
    if (
      !saved.id.startsWith("live-") &&
      !mergedDecisions.some((d) => d.id === saved.id)
    ) {
      mergedDecisions.push(saved);
    }
  }
  decisions = mergedDecisions;

  return {
    schemaMigrated,
    currentUser,
    settings,
    organizations,
    products: mergedProducts,
    variants: baseData.variants,
    transactions: baseData.transactions,
    customers: baseData.customers,
    engagementFacts: baseData.engagementFacts,
    subscriptionFacts: baseData.subscriptionFacts,
    ops: baseData.ops,
    intelligence,
    etlRuns,
    auditLogs,
    staffUsers,
    decisions,
    mining: {
      associationRules,
      forecast,
    },
    dwStats: {
      tableCounts,
      scdHistory,
      bronzeMigrated,
      bronzeTables,
      bronzeHistoryCount,
    },
  };
}
