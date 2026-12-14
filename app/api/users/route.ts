import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { supabase, user, operatorProfile, errorResponse } =
    await requireAuthenticatedOperator();
  if (errorResponse || !user) return errorResponse;

  if (operatorProfile?.role !== "superadmin") {
    return NextResponse.json(
      { error: "Only Superadmin owners can modify team roles or account status." },
      { status: 403 },
    );
  }

  const body = (await request.json()) as {
    userId: string;
    role: "superadmin" | "org_admin" | "analyst" | "staff";
    assignedOrgSlug: string | null;
    status: "active" | "suspended";
  };

  if (!body.userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  if (
    body.userId === user.id &&
    (body.status === "suspended" || body.role !== "superadmin")
  ) {
    return NextResponse.json(
      { error: "You cannot suspend or demote your own active Superadmin account." },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("superadmin_profiles")
    .update({
      role: body.role,
      assigned_org_slug: body.assignedOrgSlug || null,
      status: body.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", body.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    action: "STAFF_ROLE_UPDATED",
    entityType: "superadmin_profiles",
    entityId: body.userId,
    organizationSlug: body.assignedOrgSlug,
    details: { role: body.role, status: body.status },
  });

  return NextResponse.json({ ok: true });
}
