import {
  DEFAULT_PRESCRIPTIVE_DECISIONS,
  SANDBOX_SUBSCRIPTION_FACTS,
  SANDBOX_WATCH_FACTS,
} from "@/lib/connectors/sandbox";
import { maskSecret } from "@/lib/crypto";
import { runLoxadaEtlPipeline } from "@/lib/dw/etl";
import {
  computeAssociationRules,
  computeSalesForecast,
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

const DEFAULT_ORGS: OrganizationRecord[] = [
  {
    id: "org-manga",
    slug: "manga",
    code: "ORG-A",
    name: "Manga & Light Novel",
    businessType: "Source Content (Digital & Print)",
    pipelineStage: 1,
    description:
      "Publishes original manga chapters, print/digital light novel volumes, subscriptions, and pre-orders.",
    accentColor: "#d97706",
    status: "active",
    connector: {
      adapterType: "sandbox",
      supabaseUrl: null,
      keyHint: "Sandbox Mode",
      hasKey: false,
      writeEnabled: false,
      fieldMapping: {},
      lastSyncStatus: "sandbox_ready",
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
      "Licenses and streams episodic anime adaptations derived from top-performing Manga & Light Novel titles.",
    accentColor: "#6366f1",
    status: "active",
    connector: {
      adapterType: "sandbox",
      supabaseUrl: null,
      keyHint: "Sandbox Mode",
      hasKey: false,
      writeEnabled: false,
      fieldMapping: {},
      lastSyncStatus: "sandbox_ready",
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
      "Designs and fulfills anime-inspired apparel, hoodies, jackets, and collectibles via variants and inventory control.",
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
      lastSyncStatus: "live_connected",
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    },
  },
];

export async function getWorkspaceSnapshot(): Promise<LoxadaWorkspaceSnapshot> {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  const authUser = userRes.user;

  let schemaMigrated = false;
  let settings: SystemSettings = DEFAULT_SETTINGS;
  let organizations: OrganizationRecord[] = DEFAULT_ORGS;
  let auditLogs: AuditLogRecord[] = [];
  let staffUsers: StaffUserRecord[] = [];
  let decisions: PrescriptiveDecision[] = DEFAULT_PRESCRIPTIVE_DECISIONS;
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
        organizations = orgRows.map((row) => {
          const connRaw = Array.isArray(row.org_connectors)
            ? row.org_connectors[0]
            : row.org_connectors;
          const isMerch = row.slug === "merchandise";
          const envKey = isMerch ? process.env.MERCH_SUPABASE_KEY : undefined;
          const envUrl = isMerch ? process.env.MERCH_SUPABASE_URL : undefined;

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
              adapterType: connRaw?.adapter_type || (isMerch ? "merch_supabase" : "sandbox"),
              supabaseUrl: connRaw?.supabase_url || envUrl || null,
              keyHint:
                connRaw?.key_hint ||
                (envKey ? maskSecret(envKey) : "Sandbox Mode"),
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

      if (decRes.data && decRes.data.length > 0) {
        const dbMap = new Map(decRes.data.map((d) => [d.id, d]));
        decisions = DEFAULT_PRESCRIPTIVE_DECISIONS.map((def) => {
          const override = dbMap.get(def.id);
          if (!override) return def;
          return {
            ...def,
            status: override.status,
            decidedAt: override.decided_at,
          };
        });
      }
    }
  } catch {
    schemaMigrated = false;
  }

  // Run live + adapter extraction to build the current reconciled warehouse view
  const etlBundle = await runLoxadaEtlPipeline(organizations, "manual", false);

  // Merge any locally added/edited products from stg_products when migrated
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
                source: "sandbox",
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
      {
        id: "staff-manga-admin",
        email: "manga.lead@loxada.com",
        fullName: "Manga & LN Lead",
        role: "org_admin",
        assignedOrgSlug: "manga",
        status: "active",
        createdAt: "2026-11-01T00:00:00Z",
      },
      {
        id: "staff-anime-admin",
        email: "anime.lead@loxada.com",
        fullName: "Anime Streaming Lead",
        role: "org_admin",
        assignedOrgSlug: "anime",
        status: "active",
        createdAt: "2026-11-01T00:00:00Z",
      },
      {
        id: "staff-merch-admin",
        email: "merch.lead@loxada.com",
        fullName: "LOXADA ACM Lead",
        role: "org_admin",
        assignedOrgSlug: "merchandise",
        status: "active",
        createdAt: "2026-11-01T00:00:00Z",
      },
    ];
  }

  // Pull historical ETL runs if migrated
  let etlRuns = [etlBundle.run];
  if (schemaMigrated) {
    try {
      const { data: runRows } = await supabase
        .from("etl_runs")
        .select("*, etl_data_quality_logs(*)")
        .order("started_at", { ascending: false })
        .limit(10);
      if (runRows && runRows.length > 0) {
        const dbRuns = runRows.map((r) => ({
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
        etlRuns = dbRuns;
      }
    } catch {
      // keep live run
    }
  }

  const forecast = computeSalesForecast(
    etlBundle.transactions,
    SANDBOX_SUBSCRIPTION_FACTS,
  );
  const associationRules = computeAssociationRules(etlBundle.transactions);

  const dwTableNames = [
    "dim_organization",
    "dim_time",
    "dim_user",
    "dim_title",
    "dim_arc",
    "dim_character",
    "dim_product",
    "fact_sales",
    "fact_views",
    "fact_subs",
    "fact_inventory_snapshot",
  ] as const;

  const tableCounts: Record<string, number> = {
    dim_organization: organizations.length,
    dim_time: new Set(
      etlBundle.transactions.map((t) => t.txDate.slice(0, 10)),
    ).size,
    dim_user: etlBundle.customers.length,
    dim_title: new Set(mergedProducts.map((p) => p.seriesTitle)).size,
    dim_arc: new Set(SANDBOX_WATCH_FACTS.map((w) => w.arcName)).size,
    dim_character: new Set(SANDBOX_WATCH_FACTS.map((w) => w.characterName)).size,
    dim_product: mergedProducts.length,
    fact_sales: etlBundle.transactions.length,
    fact_views: SANDBOX_WATCH_FACTS.length,
    fact_subs: SANDBOX_SUBSCRIPTION_FACTS.length,
    fact_inventory_snapshot: mergedProducts.length,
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
    watchFacts: SANDBOX_WATCH_FACTS,
    subscriptionFacts: SANDBOX_SUBSCRIPTION_FACTS,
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
