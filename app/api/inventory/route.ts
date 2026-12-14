import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { resolveOrgWriteCredentials } from "@/lib/connectors/credentials";
import { writeMangaStockThroughProxy } from "@/lib/connectors/manga";
import { writeMerchVariantStockThroughProxy } from "@/lib/connectors/merchandise";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { supabase, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const body = (await request.json()) as {
    orgSlug: string;
    targetType?: "product" | "variant";
    externalProductId: string;
    variantId?: string;
    productName: string;
    newStockQty: number;
    reason?: string;
  };

  if (!body.orgSlug || (!body.externalProductId && !body.variantId)) {
    return NextResponse.json(
      { error: "Organization and item ID are required" },
      { status: 400 },
    );
  }

  const targetType =
    body.targetType ||
    (body.orgSlug === "merchandise" && body.variantId ? "variant" : "product");
  const normalizedQty = Math.max(0, Math.round(Number(body.newStockQty || 0)));

  const creds = await resolveOrgWriteCredentials(supabase, body.orgSlug);
  if (!creds.writeEnabled) {
    return NextResponse.json(
      {
        error:
          "Direct Store Sync is turned off for this business unit. Enable it in Connections & Sync to update live stock.",
      },
      { status: 409 },
    );
  }

  if (!creds.targetUrl || !creds.targetKey) {
    return NextResponse.json(
      { error: "Department connection URL or key is missing." },
      { status: 400 },
    );
  }

  let writeRes: { ok: boolean; status: number; error?: string } = {
    ok: false,
    status: 400,
    error: "Unsupported inventory target",
  };

  if (body.orgSlug === "merchandise" && targetType === "variant" && body.variantId) {
    writeRes = await writeMerchVariantStockThroughProxy(
      creds.targetUrl,
      creds.targetKey,
      body.variantId,
      normalizedQty,
    );
  } else if (body.orgSlug === "manga") {
    writeRes = await writeMangaStockThroughProxy(
      creds.targetUrl,
      creds.targetKey,
      body.externalProductId,
      normalizedQty,
    );
  }

  if (!writeRes.ok) {
    return NextResponse.json(
      {
        error: `Live stock update failed (${writeRes.status}): ${writeRes.error || "Check secret key permissions"}`,
      },
      { status: 400 },
    );
  }

  if (targetType === "product" && body.externalProductId) {
    await supabase
      .from("stg_products")
      .update({
        stock_qty: normalizedQty,
        extracted_at: new Date().toISOString(),
      })
      .eq("organization_slug", body.orgSlug)
      .eq("external_product_id", body.externalProductId);
  }

  await recordAuditLog({
    action: "INVENTORY_ADJUSTED",
    entityType: targetType === "variant" ? "product_variants" : "products",
    entityId: body.variantId || body.externalProductId,
    organizationSlug: body.orgSlug,
    writeThroughApplied: true,
    details: {
      productName: body.productName,
      newStockQty: normalizedQty,
      reason: body.reason || "Manual Superadmin stock adjustment",
    },
  });

  return NextResponse.json({
    ok: true,
    writeThroughApplied: true,
    message: `Updated live stock for ${body.productName} to ${normalizedQty}.`,
  });
}
