import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { supabase, user, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse || !user) return errorResponse!;

  const body = (await request.json()) as {
    companyName?: string;
    defaultCurrency?: "PHP" | "USD";
    usdToPhpRate?: number;
    etlSchedule?: string;
    dataRetentionDays?: number;
    piiMaskingEnabled?: boolean;
    auditLoggingEnabled?: boolean;
    fullName?: string;
  };

  if (body.fullName) {
    await supabase
      .from("superadmin_profiles")
      .update({ full_name: body.fullName, updated_at: new Date().toISOString() })
      .eq("id", user.id);
  }

  const { error } = await supabase.from("system_settings").upsert(
    {
      id: "global",
      company_name: body.companyName || "Loxada Entertainments",
      default_currency: body.defaultCurrency || "PHP",
      usd_to_php_rate: Number(body.usdToPhpRate || 58),
      etl_schedule: body.etlSchedule || "daily_0200",
      data_retention_days: Number(body.dataRetentionDays || 365),
      pii_masking_enabled: body.piiMaskingEnabled ?? true,
      audit_logging_enabled: body.auditLoggingEnabled ?? true,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    action: "SYSTEM_SETTINGS_UPDATED",
    entityType: "system_settings",
    entityId: "global",
    details: {
      defaultCurrency: body.defaultCurrency,
      etlSchedule: body.etlSchedule,
      piiMaskingEnabled: body.piiMaskingEnabled,
    },
  });

  return NextResponse.json({ ok: true });
}
