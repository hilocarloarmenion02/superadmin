import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { writeMerchProductThroughProxy } from "@/lib/connectors/merchandise";
import { decryptSecret } from "@/lib/crypto";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { supabase, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const body = (await request.json()) as {
    mode: "create" | "update";
    externalId?: string;
    orgSlug: string;
    sku: string;
    name: string;
    seriesTitle: string;
    category: string;
    formatOrSize: string;
    priceUsd: number;
    stockQty: number;
    isActive: boolean;
    description?: string;
  };

  if (!body.name || !body.orgSlug) {
    return NextResponse.json(
      { error: "Product name and organization are required" },
      { status: 400 },
    );
  }

  const externalId =
    body.externalId ||
    `${body.orgSlug.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-6)}`;
  const slug = body.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  let writeThroughApplied = false;
  let writeThroughMessage = "Saved to Superadmin Staging & DW";

  // Check if write-through proxy is enabled for this organization
  if (body.orgSlug === "merchandise") {
    const { data: orgRow } = await supabase
      .from("organizations")
      .select("id, org_connectors(supabase_url, encrypted_api_key, write_enabled)")
      .eq("slug", "merchandise")
      .maybeSingle();

    const connRaw = Array.isArray(orgRow?.org_connectors)
      ? orgRow.org_connectors[0]
      : orgRow?.org_connectors;

    if (connRaw?.write_enabled) {
      const targetUrl =
        connRaw.supabase_url || process.env.MERCH_SUPABASE_URL || "";
      let targetKey = process.env.MERCH_SUPABASE_KEY || "";
      if (connRaw.encrypted_api_key) {
        try {
          targetKey = decryptSecret(connRaw.encrypted_api_key);
        } catch {
          // fallback
        }
      }
      if (targetUrl && targetKey) {
        const res = await writeMerchProductThroughProxy(
          targetUrl,
          targetKey,
          body.mode,
          {
            externalId: body.externalId,
            name: body.name,
            slug,
            series: body.seriesTitle || "Original IP",
            category: body.category || "Apparel",
            price: Number(body.priceUsd || 0),
            sku: body.sku,
            is_active: body.isActive,
            description: body.description,
          },
        );
        if (res.ok) {
          writeThroughApplied = true;
          writeThroughMessage =
            "Write-Through Proxy applied directly to Merchandise Supabase & synced to Staging";
        } else {
          writeThroughMessage = `Write-Through blocked by remote RLS (${res.status}); saved to Superadmin Staging instead`;
        }
      }
    }
  }

  const { error } = await supabase.from("stg_products").upsert(
    {
      organization_slug: body.orgSlug,
      external_product_id: externalId,
      sku: body.sku || externalId,
      name: body.name,
      series_title: body.seriesTitle || "Original IP",
      category: body.category || "General",
      format_or_size: body.formatOrSize || "Standard",
      unit_price: Number(body.priceUsd || 0),
      currency: "USD",
      stock_qty: Number(body.stockQty || 0),
      reserved_qty: 0,
      is_active: body.isActive ?? true,
      extracted_at: new Date().toISOString(),
    },
    { onConflict: "organization_slug,external_product_id" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    action: body.mode === "create" ? "PRODUCT_CREATED" : "PRODUCT_UPDATED",
    entityType: "stg_products",
    entityId: externalId,
    organizationSlug: body.orgSlug,
    writeThroughApplied,
    details: { name: body.name, priceUsd: body.priceUsd, message: writeThroughMessage },
  });

  return NextResponse.json({
    ok: true,
    externalId,
    writeThroughApplied,
    message: writeThroughMessage,
  });
}
