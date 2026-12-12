import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function requireAuthenticatedOperator() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return {
      supabase,
      user: null,
      errorResponse: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      ),
    };
  }
  return { supabase, user: data.user, errorResponse: null };
}

export async function recordAuditLog(params: {
  action: string;
  entityType: string;
  entityId?: string | null;
  organizationSlug?: string | null;
  writeThroughApplied?: boolean;
  details?: Record<string, unknown>;
}) {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    await supabase.from("admin_audit_logs").insert({
      actor_id: data.user?.id ?? null,
      actor_email: data.user?.email ?? "executive@loxada.com",
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      organization_slug: params.organizationSlug ?? null,
      write_through_applied: Boolean(params.writeThroughApplied),
      details: params.details ?? {},
    });
  } catch {
    // Non-fatal if migration hasn't been applied yet
  }
}
