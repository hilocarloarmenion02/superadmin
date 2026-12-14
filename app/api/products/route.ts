import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { writeAnimeTitleThroughProxy } from "@/lib/connectors/anime";
import { resolveOrgWriteCredentials } from "@/lib/connectors/credentials";
import { writeMangaProductThroughProxy } from "@/lib/connectors/manga";
import { writeMerchProductThroughProxy } from "@/lib/connectors/merchandise";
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
    releaseYear?: number | null;
    rating?: number | null;
    featured?: boolean;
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
  let writeThroughMessage =
    body.mode === "update"
      ? "Direct Store Sync is disabled for this business unit; enable it in Connections & Sync to push edits directly to the department database."
      : "Saved locally to staging (enable Direct Store Sync in Connections & Sync to create directly in the live store).";

  const creds = await resolveOrgWriteCredentials(supabase, body.orgSlug);
  if (creds.writeEnabled && creds.targetUrl && creds.targetKey) {
    let res: { ok: boolean; status: number; error?: string } = {
      ok: false,
      status: 0,
    };

    if (body.orgSlug === "merchandise") {
      const parsedSizes = (body.formatOrSize || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      res = await writeMerchProductThroughProxy(
        creds.targetUrl,
        creds.targetKey,
        body.mode,
        {
          externalId: body.externalId,
          name: body.name,
          slug,
          series: body.seriesTitle || "Original IP",
          category: body.category || "Apparel",
          price: Number(body.priceUsd || 0),
          sku: body.sku,
          sizes: parsedSizes.length > 0 ? parsedSizes : undefined,
          is_active: body.isActive,
          description: body.description,
        },
      );
    } else if (body.orgSlug === "manga") {
      res = await writeMangaProductThroughProxy(
        creds.targetUrl,
        creds.targetKey,
        body.mode,
        {
          externalId: body.externalId,
          title: body.name,
          slug,
          sku: body.sku,
          genre: body.category || undefined,
          format: body.formatOrSize || "Manga",
          synopsis: body.description,
          priceUsd: Number(body.priceUsd || 0),
          stock: Number(body.stockQty || 0),
          isActive: body.isActive ?? true,
        },
      );
    } else if (body.orgSlug === "anime") {
      res = await writeAnimeTitleThroughProxy(
        creds.targetUrl,
        creds.targetKey,
        body.mode,
        {
          externalId: body.externalId,
          title: body.name,
          slug,
          synopsis: body.description || null,
          releaseYear: body.releaseYear ?? null,
          rating: body.rating ?? null,
          featured: body.featured,
        },
      );
    }

    if (res.ok) {
      writeThroughApplied = true;
      writeThroughMessage = `Saved directly to live ${body.orgSlug} Supabase & synced.`;
    } else {
      return NextResponse.json(
        {
          error: `Store sync failed (${res.status}): ${res.error || "Check API key permissions"}`,
        },
        { status: 400 },
      );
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
    details: {
      name: body.name,
      priceUsd: body.priceUsd,
      message: writeThroughMessage,
    },
  });

  return NextResponse.json({
    ok: true,
    externalId,
    writeThroughApplied,
    message: writeThroughMessage,
  });
}
