import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { supabase, user, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse || !user) return errorResponse!;

  const body = (await request.json()) as {
    id: string;
    title: string;
    category: string;
    targetOrgSlug: string;
    recommendationText: string;
    supportingMetrics: Record<string, string | number>;
    status: "approved" | "dismissed" | "pending";
  };

  const { error } = await supabase.from("prescriptive_decisions").upsert(
    {
      id: body.id,
      title: body.title,
      category: body.category,
      target_org_slug: body.targetOrgSlug,
      recommendation_text: body.recommendationText,
      supporting_metrics: body.supportingMetrics ?? {},
      status: body.status,
      decided_by: user.id,
      decided_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    action: `DECISION_${body.status.toUpperCase()}`,
    entityType: "prescriptive_decisions",
    entityId: body.id,
    organizationSlug: body.targetOrgSlug,
    details: { title: body.title, status: body.status },
  });

  return NextResponse.json({ ok: true });
}
