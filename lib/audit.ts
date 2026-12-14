import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export interface OperatorProfileInfo {
  role: "superadmin" | "org_admin" | "analyst" | "staff";
  status: "active" | "suspended";
  assignedOrgSlug: string | null;
}

export async function requireAuthenticatedOperator() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return {
      supabase,
      user: null,
      operatorProfile: null as OperatorProfileInfo | null,
      errorResponse: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      ),
    };
  }

  let operatorProfile: OperatorProfileInfo = {
    role: "superadmin",
    status: "active",
    assignedOrgSlug: null,
  };

  try {
    const { data: profile } = await supabase
      .from("superadmin_profiles")
      .select("role, status, assigned_org_slug")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profile) {
      operatorProfile = {
        role: (profile.role as OperatorProfileInfo["role"]) || "org_admin",
        status: (profile.status as OperatorProfileInfo["status"]) || "active",
        assignedOrgSlug: profile.assigned_org_slug ?? null,
      };
    }
  } catch {
    // Non-fatal if superadmin_profiles table isn't initialized yet
  }

  if (operatorProfile.status === "suspended") {
    return {
      supabase,
      user: null,
      operatorProfile: null as OperatorProfileInfo | null,
      errorResponse: NextResponse.json(
        { error: "Account is suspended. Contact a Superadmin owner." },
        { status: 403 },
      ),
    };
  }

  return { supabase, user: data.user, operatorProfile, errorResponse: null };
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
