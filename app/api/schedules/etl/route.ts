import { runLoxadaEtlPipeline } from "@/lib/dw/etl";
import { DEFAULT_ORGS, mapOrganizationRows } from "@/lib/dw/repository";
import { createAdminClient } from "@/lib/supabase/admin";
import { OrganizationRecord } from "@/lib/types";
import { handleSchedule } from "@vercel/schedules";

export const maxDuration = 60;

export const POST = handleSchedule(async (metadata) => {
  // Drop stale schedule dispatches older than 50 minutes
  if (Date.now() - metadata.scheduledAt.getTime() > 50 * 60 * 1000) {
    return;
  }

  const admin = createAdminClient();
  if (!admin) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required for scheduled ETL sync.",
    );
  }

  // Idempotency guard for duplicate schedule dispatches
  const { data: existingRun } = await admin
    .from("etl_runs")
    .select("id")
    .contains("summary", { executionId: metadata.executionId })
    .limit(1)
    .maybeSingle();

  if (existingRun) {
    return;
  }

  const { data: settingsRow } = await admin
    .from("system_settings")
    .select("etl_schedule")
    .eq("id", "global")
    .maybeSingle();

  const scheduleMode = settingsRow?.etl_schedule || "daily_0200";
  if (scheduleMode === "manual_only") {
    return;
  }
  if (
    scheduleMode === "daily_0200" &&
    metadata.scheduledAt.getUTCHours() !== 2
  ) {
    return;
  }

  let organizations: OrganizationRecord[] = DEFAULT_ORGS;
  const { data: orgRows, error: orgErr } = await admin
    .from("organizations")
    .select(
      "id, slug, code, name, business_type, pipeline_stage, description, accent_color, status, org_connectors(adapter_type, supabase_url, key_hint, encrypted_api_key, write_enabled, field_mapping, last_sync_status, last_synced_at, last_error)",
    )
    .order("pipeline_stage", { ascending: true });

  const schemaMigrated = !orgErr && Boolean(orgRows);
  if (schemaMigrated && orgRows && orgRows.length > 0) {
    organizations = mapOrganizationRows(orgRows);
  }

  await runLoxadaEtlPipeline(
    organizations,
    "scheduled",
    schemaMigrated,
    admin,
    metadata.executionId,
  );
});
