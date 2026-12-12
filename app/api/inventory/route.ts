import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { supabase, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const body = (await request.json()) as {
    orgSlug: string;
    externalProductId: string;
    productName: string;
    newStockQty: number;
    reason?: string;
  };

  if (!body.orgSlug || !body.externalProductId) {
    return NextResponse.json(
      { error: "Organization and product ID are required" },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("stg_products")
    .update({
      stock_qty: Math.max(0, Number(body.newStockQty || 0)),
      extracted_at: new Date().toISOString(),
    })
    .eq("organization_slug", body.orgSlug)
    .eq("external_product_id", body.externalProductId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    action: "INVENTORY_ADJUSTED",
    entityType: "stg_products",
    entityId: body.externalProductId,
    organizationSlug: body.orgSlug,
    details: {
      productName: body.productName,
      newStockQty: body.newStockQty,
      reason: body.reason || "Manual Superadmin stock adjustment",
    },
  });

  return NextResponse.json({ ok: true });
}
