import { requireAuthenticatedOperator } from "@/lib/audit";
import { resolveOrgWriteCredentials } from "@/lib/connectors/credentials";
import { inspectDepartmentOpenApiSchema } from "@/lib/connectors/schema-discovery";
import { NextResponse } from "next/server";

export async function GET() {
  const { supabase, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const targets: {
    orgSlug: string;
    schemaName: "src_manga" | "src_anime" | "src_merch";
  }[] = [
    { orgSlug: "manga", schemaName: "src_manga" },
    { orgSlug: "anime", schemaName: "src_anime" },
    { orgSlug: "merchandise", schemaName: "src_merch" },
  ];

  const creds = await Promise.all(
    targets.map((t) => resolveOrgWriteCredentials(supabase, t.orgSlug)),
  );

  const reports = await Promise.all(
    targets.map((t, idx) =>
      inspectDepartmentOpenApiSchema({
        schemaName: t.schemaName,
        sourceUrl: creds[idx].targetUrl,
        sourceKey: creds[idx].targetKey,
      }),
    ),
  );

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    reports,
  });
}
