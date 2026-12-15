import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { runLoxadaEtlPipeline } from "@/lib/dw/etl";
import { getWorkspaceSnapshot } from "@/lib/dw/repository";
import { NextResponse } from "next/server";

export const maxDuration = 60;

export async function POST() {
  const { errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const snapshot = await getWorkspaceSnapshot();
  const bundle = await runLoxadaEtlPipeline(
    snapshot.organizations,
    "manual",
    snapshot.schemaMigrated,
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
    schemaMigrated: snapshot.schemaMigrated,
  });
}
