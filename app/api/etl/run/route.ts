import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { runLoxadaEtlPipeline } from "@/lib/dw/etl";
import { DbOrgRow, DEFAULT_ORGS, mapOrganizationRows } from "@/lib/dw/repository";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

export const maxDuration = 300;

export async function POST() {
  const { supabase, user, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse || !user) return errorResponse!;

  const dbClient = createAdminClient() ?? supabase;

  let organizations = DEFAULT_ORGS;
  let schemaMigrated = false;
  try {
    const { data: orgRows, error: orgErr } = await dbClient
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
    }
  } catch {
    // Fall back to default organization config cleanly
  }

  const bundle = await runLoxadaEtlPipeline(
    organizations,
    "manual",
    schemaMigrated,
    dbClient,
  );

  await recordAuditLog({
    action: "ETL_PIPELINE_EXECUTED",
    entityType: "etl_runs",
    entityId: bundle.run.id,
    details: {
      extracted: bundle.run.recordsExtracted,
      loaded: bundle.run.recordsLoaded,
      qualityScore: bundle.run.qualityScore,
    },
  });

  return NextResponse.json({
    ok: true,
    run: bundle.run,
    schemaMigrated,
  });
}
