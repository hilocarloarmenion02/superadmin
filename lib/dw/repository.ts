import { maskSecret } from "@/lib/crypto";
import { runLoxadaEtlPipeline } from "@/lib/dw/etl";
import {
  computeAssociationRules,
  computeSalesForecast,
  generateLivePrescriptiveDecisions,
} from "@/lib/dw/mining";
import { createClient } from "@/lib/supabase/server";
import {
  AuditLogRecord,
  LoxadaWorkspaceSnapshot,
  OrganizationRecord,
  PrescriptiveDecision,
  StaffUserRecord,
  SystemSettings,
} from "@/lib/types";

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

  const etlBundle = await runLoxadaEtlPipeline(organizations, "manual", false);

  let mergedProducts = etlBundle.products;
  if (schemaMigrated) {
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

  let etlRuns = [etlBundle.run];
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
            etlBundle.run.reconciliation,
        }));
      }
    } catch {
      // keep live run
    }
  }

  const forecast = computeSalesForecast(
    etlBundle.transactions,
    etlBundle.subscriptionFacts,
  );
  const associationRules = computeAssociationRules(etlBundle.transactions);

  // Merge live threshold-generated decisions with any persisted user statuses
  const liveGeneratedDecisions = generateLivePrescriptiveDecisions(
    etlBundle.variants,
    etlBundle.transactions,
    etlBundle.subscriptionFacts,
    etlBundle.engagementFacts,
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
    if (!mergedDecisions.some((d) => d.id === saved.id)) {
      mergedDecisions.push(saved);
    }
  }
  decisions = mergedDecisions;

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

  const tableCounts: Record<string, number> = {
    dim_organization: organizations.length,
    dim_time: new Set(
      etlBundle.transactions.map((t) => t.txDate.slice(0, 10)),
    ).size,
    dim_user: etlBundle.customers.length,
    dim_category: new Set(mergedProducts.map((p) => p.category)).size,
    dim_title: new Set(mergedProducts.map((p) => p.seriesTitle)).size,
    dim_product: mergedProducts.length,
    dim_supplier: etlBundle.suppliersCount,
    fact_sales: etlBundle.transactions.length,
    fact_subs: etlBundle.subscriptionFacts.length,
    fact_inventory_snapshot: mergedProducts.filter(
      (p) => p.orgSlug === "manga" || p.orgSlug === "merchandise",
    ).length,
    fact_engagement: etlBundle.engagementFacts.length,
  };

  let scdHistory: LoxadaWorkspaceSnapshot["dwStats"]["scdHistory"] =
    mergedProducts.slice(0, 8).map((p, idx) => ({
      productKey: idx + 1,
      naturalProductId: p.externalId,
      productName: p.name,
      category: p.category,
      unitPriceUsd: p.priceUsd,
      effectiveFrom: p.updatedAt,
      effectiveTo: null,
      isCurrent: true,
    }));

  if (schemaMigrated) {
    try {
      const countResults = await Promise.all(
        dwTableNames.map(async (tbl) => {
          const { count } = await supabase
            .from(tbl)
            .select("*", { count: "exact", head: true });
          return [tbl, count ?? 0] as const;
        }),
      );
      for (const [tbl, cnt] of countResults) {
        if (cnt > 0) tableCounts[tbl] = cnt;
      }

      const { data: scdRows } = await supabase
        .from("dim_product")
        .select(
          "product_key, natural_product_id, product_name, category, unit_price, effective_from, effective_to, is_current",
        )
        .order("effective_from", { ascending: false })
        .limit(15);

      if (scdRows && scdRows.length > 0) {
        scdHistory = scdRows.map((r) => ({
          productKey: r.product_key,
          naturalProductId: r.natural_product_id,
          productName: r.product_name,
          category: r.category,
          unitPriceUsd: Number(r.unit_price),
          effectiveFrom: r.effective_from,
          effectiveTo: r.effective_to,
          isCurrent: Boolean(r.is_current),
        }));
      }
    } catch {
      // Keep computed counts
    }
  }

  return {
    schemaMigrated,
    currentUser,
    settings,
    organizations,
    products: mergedProducts,
    variants: etlBundle.variants,
    transactions: etlBundle.transactions,
    customers: etlBundle.customers,
    engagementFacts: etlBundle.engagementFacts,
    subscriptionFacts: etlBundle.subscriptionFacts,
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
    },
  };
}
