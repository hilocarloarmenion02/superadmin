import { fetchSupabaseRestAll } from "@/lib/connectors/rest";
import { EtlQualityLog } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface BronzeTableSpec {
  table: string;
  orderBy?: string;
}

export const BRONZE_SCHEMA_REGISTRY: Record<
  "src_manga" | "src_anime" | "src_merch",
  { orgSlug: "manga" | "anime" | "merchandise"; tables: BronzeTableSpec[] }
> = {
  src_manga: {
    orgSlug: "manga",
    tables: [
      { table: "profiles", orderBy: "id.asc" },
      { table: "categories", orderBy: "id.asc" },
      { table: "suppliers", orderBy: "id.asc" },
      { table: "warehouses", orderBy: "id.asc" },
      { table: "products", orderBy: "id.asc" },
      { table: "product_variants", orderBy: "id.asc" },
      { table: "manga_series", orderBy: "id.asc" },
      { table: "chapters", orderBy: "id.asc" },
      { table: "chapter_pages", orderBy: "id.asc" },
      { table: "novel_chapters", orderBy: "id.asc" },
      { table: "author_applications", orderBy: "id.asc" },
      { table: "cart_items", orderBy: "id.asc" },
      { table: "orders", orderBy: "id.asc" },
      { table: "order_items", orderBy: "id.asc" },
      { table: "product_chapters", orderBy: "id.asc" },
      { table: "product_novel_chapters", orderBy: "id.asc" },
      { table: "user_library", orderBy: "id.asc" },
      { table: "novel_library", orderBy: "id.asc" },
      { table: "inventory_movements", orderBy: "id.asc" },
      { table: "purchase_orders", orderBy: "id.asc" },
      { table: "purchase_order_items", orderBy: "id.asc" },
      { table: "operating_expenses", orderBy: "id.asc" },
      { table: "sales_targets", orderBy: "id.asc" },
      { table: "sales_forecasts", orderBy: "id.asc" },
      { table: "refunds", orderBy: "id.asc" },
      { table: "audit_logs", orderBy: "id.asc" },
      { table: "analytics_history", orderBy: "id.asc" },
      { table: "series_follows", orderBy: "id.asc" },
      { table: "reading_progress", orderBy: "id.asc" },
      { table: "order_events", orderBy: "id.asc" },
      { table: "reviews", orderBy: "id.asc" },
      { table: "notifications", orderBy: "id.asc" },
      { table: "chapter_comments", orderBy: "id.asc" },
      { table: "series_views", orderBy: "id.asc" },
      { table: "user_reader_preferences", orderBy: "user_id.asc" },
    ],
  },
  src_anime: {
    orgSlug: "anime",
    tables: [
      { table: "anime", orderBy: "id.asc" },
      { table: "genres", orderBy: "id.asc" },
      { table: "anime_genres", orderBy: "anime_id.asc,genre_id.asc" },
      { table: "episodes", orderBy: "id.asc" },
      { table: "subscriptions", orderBy: "id.asc" },
      { table: "admin_users", orderBy: "user_id.asc" },
      { table: "payment_requests", orderBy: "id.asc" },
      { table: "favorites", orderBy: "user_id.asc,anime_id.asc" },
      { table: "notifications", orderBy: "id.asc" },
    ],
  },
  src_merch: {
    orgSlug: "merchandise",
    tables: [
      { table: "products", orderBy: "id.asc" },
      { table: "product_variants", orderBy: "id.asc" },
      { table: "profiles", orderBy: "id.asc" },
      { table: "orders", orderBy: "id.asc" },
      { table: "order_items", orderBy: "id.asc" },
      { table: "supplier_registry", orderBy: "id.asc" },
      { table: "product_supplier_sources", orderBy: "id.asc" },
      { table: "supplier_purchase_orders", orderBy: "id.asc" },
      { table: "supplier_purchase_order_lines", orderBy: "id.asc" },
      { table: "supplier_receipts", orderBy: "id.asc" },
      { table: "supplier_receipt_lines", orderBy: "id.asc" },
      { table: "inventory_movements", orderBy: "id.asc" },
      { table: "order_status_history", orderBy: "id.asc" },
      { table: "payments", orderBy: "id.asc" },
      { table: "payment_events", orderBy: "id.asc" },
      { table: "shipments", orderBy: "id.asc" },
      { table: "returns", orderBy: "id.asc" },
      { table: "return_items", orderBy: "id.asc" },
      { table: "admin_audit_log", orderBy: "id.asc" },
    ],
  },
};

export interface BronzeMirrorSummary {
  tablesSynced: number;
  rowsMirrored: number;
  historyInserted: number;
  schemaMissing: boolean;
  qualityLogs: EtlQualityLog[];
}

export async function syncBronzeSchemaForOrg(params: {
  supabase: SupabaseClient;
  schemaName: "src_manga" | "src_anime" | "src_merch";
  sourceUrl?: string;
  sourceKey?: string;
  etlRunId?: string | null;
}): Promise<BronzeMirrorSummary> {
  const { supabase, schemaName, sourceUrl, sourceKey, etlRunId } = params;
  const spec = BRONZE_SCHEMA_REGISTRY[schemaName];
  const now = new Date().toISOString();
  const qualityLogs: EtlQualityLog[] = [];

  if (!sourceUrl || !sourceKey) {
    return {
      tablesSynced: 0,
      rowsMirrored: 0,
      historyInserted: 0,
      schemaMissing: false,
      qualityLogs,
    };
  }

  let tablesSynced = 0;
  let rowsMirrored = 0;
  let historyInserted = 0;
  let schemaMissing = false;

  // Process in bounded batches of 6 tables so REST connections stay well-behaved
  for (let i = 0; i < spec.tables.length; i += 6) {
    const batch = spec.tables.slice(i, i + 6);
    const fetched = await Promise.all(
      batch.map(async (t) => {
        const orderQuery = t.orderBy ? `&order=${t.orderBy}` : "";
        const res = await fetchSupabaseRestAll<Record<string, unknown>>(
          sourceUrl,
          sourceKey,
          `${t.table}?select=*${orderQuery}`,
          1000,
          100000,
        );
        return { spec: t, res };
      }),
    );

    for (const { spec: t, res } of fetched) {
      if (!res.ok || !res.data) {
        if (res.status === 404) {
          qualityLogs.push({
            id: `dq-bronze-404-${schemaName}-${t.table}`,
            organizationSlug: spec.orgSlug,
            severity: "info",
            ruleName: "BRONZE_TABLE_UNAVAILABLE",
            affectedTable: `${schemaName}.${t.table}`,
            recordsAffected: 0,
            message: `Source table ${t.table} not found or blocked on ${spec.orgSlug}; skipped.`,
            createdAt: now,
          });
        } else if (res.error) {
          qualityLogs.push({
            id: `dq-bronze-err-${schemaName}-${t.table}`,
            organizationSlug: spec.orgSlug,
            severity: "warning",
            ruleName: "BRONZE_EXTRACT_WARNING",
            affectedTable: `${schemaName}.${t.table}`,
            recordsAffected: 0,
            message: `Could not extract ${t.table} (${res.status}): ${res.error.slice(0, 140)}`,
            createdAt: now,
          });
        }
        continue;
      }

      tablesSynced += 1;
      const rows = res.data;
      if (rows.length === 0) continue;

      for (let c = 0; c < rows.length; c += 1000) {
        const chunk = rows.slice(c, c + 1000);
        const { data: rpcData, error: rpcErr } = await supabase.rpc(
          "upsert_bronze_table",
          {
            p_schema: schemaName,
            p_table: t.table,
            p_rows: chunk,
            p_etl_run_id: etlRunId ?? null,
          },
        );

        if (rpcErr) {
          if (
            rpcErr.message.includes("Could not find the function") ||
            rpcErr.message.includes("does not exist")
          ) {
            schemaMissing = true;
            qualityLogs.push({
              id: `dq-bronze-nomigration-${schemaName}`,
              organizationSlug: spec.orgSlug,
              severity: "info",
              ruleName: "BRONZE_MIGRATION_PENDING",
              affectedTable: schemaName,
              recordsAffected: 0,
              message:
                "Bronze mirror migration (002_bronze_source_mirrors.sql) not yet applied in Superadmin Supabase.",
              createdAt: now,
            });
            return {
              tablesSynced,
              rowsMirrored,
              historyInserted,
              schemaMissing,
              qualityLogs,
            };
          }
          qualityLogs.push({
            id: `dq-bronze-rpc-${schemaName}-${t.table}-${c}`,
            organizationSlug: spec.orgSlug,
            severity: "warning",
            ruleName: "BRONZE_UPSERT_WARNING",
            affectedTable: `${schemaName}.${t.table}`,
            recordsAffected: chunk.length,
            message: `Mirror upsert error on ${schemaName}.${t.table}: ${rpcErr.message.slice(0, 140)}`,
            createdAt: now,
          });
        } else if (rpcData) {
          const parsed = rpcData as {
            upserted?: number;
            historyInserted?: number;
          };
          rowsMirrored += Number(parsed.upserted ?? chunk.length);
          historyInserted += Number(parsed.historyInserted ?? 0);
        }
      }
    }
  }

  qualityLogs.push({
    id: `dq-bronze-ok-${schemaName}`,
    organizationSlug: spec.orgSlug,
    severity: "info",
    ruleName: "BRONZE_MIRROR_SYNCED",
    affectedTable: schemaName,
    recordsAffected: rowsMirrored,
    message: `Mirrored ${tablesSynced}/${spec.tables.length} tables (${rowsMirrored} rows, ${historyInserted} new historical snapshots) into ${schemaName}.`,
    createdAt: now,
  });

  return {
    tablesSynced,
    rowsMirrored,
    historyInserted,
    schemaMissing,
    qualityLogs,
  };
}
