import { recordAuditLog, requireAuthenticatedOperator } from "@/lib/audit";
import { extractAnimeLive } from "@/lib/connectors/anime";
import { resolveOrgWriteCredentials } from "@/lib/connectors/credentials";
import { extractMangaLive } from "@/lib/connectors/manga";
import { extractMerchandiseLive } from "@/lib/connectors/merchandise";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { NextResponse } from "next/server";

const CORE_ORG_SLUGS = new Set(["manga", "anime", "merchandise"]);

export async function POST(request: Request) {
  const { supabase, operatorProfile, errorResponse } =
    await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const body = (await request.json()) as {
    action: "upsert_org" | "toggle_status" | "update_connector" | "test_connector";
    id?: string;
    slug?: string;
    code?: string;
    name?: string;
    businessType?: string;
    pipelineStage?: number;
    description?: string;
    accentColor?: string;
    status?: "active" | "inactive";
    adapterType?: string;
    supabaseUrl?: string;
    apiKey?: string;
    writeEnabled?: boolean;
    fieldMapping?: Record<string, string>;
  };

  if (body.action === "test_connector") {
    const resolvedCreds =
      !body.apiKey && body.slug
        ? await resolveOrgWriteCredentials(supabase, body.slug)
        : null;
    const effectiveUrl = body.supabaseUrl || resolvedCreds?.targetUrl;
    const effectiveKey = body.apiKey || resolvedCreds?.targetKey;

    if (
      body.adapterType === "manga_supabase" ||
      (!body.adapterType && body.slug === "manga")
    ) {
      const testResult = await extractMangaLive(
        effectiveUrl || process.env.MANGA_SUPABASE_URL,
        effectiveKey || process.env.MANGA_SUPABASE_KEY,
      );
      return NextResponse.json({
        ok: testResult.connected,
        adapterType: "manga_supabase",
        productsFound: testResult.products.length,
        variantsFound: testResult.variants.length,
        seriesFound: testResult.seriesCount,
        chaptersFound: testResult.chaptersCount,
        ordersLiveAccessible: testResult.ordersLiveAccessible,
        error: testResult.error ?? null,
      });
    }

    if (
      body.adapterType === "anime_supabase" ||
      (!body.adapterType && body.slug === "anime")
    ) {
      const testResult = await extractAnimeLive(
        effectiveUrl || process.env.ANIME_SUPABASE_URL,
        effectiveKey || process.env.ANIME_SUPABASE_KEY,
      );
      return NextResponse.json({
        ok: testResult.connected,
        adapterType: "anime_supabase",
        titlesFound: testResult.titles.length,
        episodesFound: testResult.episodes.length,
        genresFound: testResult.genres.length,
        productsFound: testResult.products.length,
        subscriptionsLiveAccessible: testResult.subscriptionsLiveAccessible,
        favoritesLiveAccessible: testResult.favoritesLiveAccessible,
        error: testResult.error ?? null,
      });
    }

    const testResult = await extractMerchandiseLive(
      effectiveUrl || process.env.MERCH_SUPABASE_URL,
      effectiveKey || process.env.MERCH_SUPABASE_KEY,
    );
    return NextResponse.json({
      ok: testResult.connected,
      adapterType: "merch_supabase",
      productsFound: testResult.products.length,
      variantsFound: testResult.variants.length,
      ordersLiveAccessible: testResult.ordersLiveAccessible,
      error: testResult.error ?? null,
    });
  }

  if (operatorProfile?.role !== "superadmin") {
    return NextResponse.json(
      { error: "Only Superadmin owners can modify organization settings or connectors." },
      { status: 403 },
    );
  }

  if (body.action === "toggle_status" && body.id && body.status) {
    const { error } = await supabase
      .from("organizations")
      .update({ status: body.status, updated_at: new Date().toISOString() })
      .eq("id", body.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    await recordAuditLog({
      action: "ORG_STATUS_UPDATED",
      entityType: "organizations",
      entityId: body.id,
      organizationSlug: body.slug ?? null,
      details: { status: body.status },
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "upsert_org") {
    if (!body.name || !body.slug || !body.code) {
      return NextResponse.json(
        { error: "Name, slug, and code are required" },
        { status: 400 },
      );
    }

    const normalizedSlug = body.slug.toLowerCase().trim();
    if (!CORE_ORG_SLUGS.has(normalizedSlug)) {
      return NextResponse.json(
        {
          error:
            "Only the three connected Loxada divisions (manga, anime, merchandise) are supported.",
        },
        { status: 400 },
      );
    }

    const { data: orgRow, error } = await supabase
      .from("organizations")
      .upsert(
        {
          ...(body.id ? { id: body.id } : {}),
          slug: body.slug.toLowerCase().trim(),
          code: body.code.toUpperCase().trim(),
          name: body.name.trim(),
          business_type: body.businessType || "Product Division",
          pipeline_stage: body.pipelineStage ?? 1,
          description: body.description ?? "",
          accent_color: body.accentColor || "#6366f1",
          status: body.status || "active",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" },
      )
      .select("id, slug")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await supabase.from("dim_organization").upsert(
      {
        org_slug: orgRow.slug,
        org_code: body.code.toUpperCase().trim(),
        org_name: body.name.trim(),
        business_role: body.businessType || "Product Division",
        pipeline_stage: body.pipelineStage ?? 1,
        status: body.status || "active",
      },
      { onConflict: "org_slug" },
    );

    await supabase.from("org_connectors").upsert(
      {
        organization_id: orgRow.id,
        adapter_type: body.adapterType || "custom_supabase",
        supabase_url: body.supabaseUrl || null,
        write_enabled: Boolean(body.writeEnabled),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id" },
    );

    await recordAuditLog({
      action: body.id ? "ORG_UPDATED" : "ORG_CREATED",
      entityType: "organizations",
      entityId: orgRow.id,
      organizationSlug: orgRow.slug,
      details: { name: body.name, code: body.code },
    });

    return NextResponse.json({ ok: true, id: orgRow.id });
  }

  if (body.action === "update_connector" && body.id) {
    const updatePayload: Record<string, unknown> = {
      organization_id: body.id,
      adapter_type: body.adapterType || "custom_supabase",
      supabase_url: body.supabaseUrl || null,
      write_enabled: Boolean(body.writeEnabled),
      field_mapping: body.fieldMapping ?? {},
      updated_at: new Date().toISOString(),
    };

    if (body.apiKey && body.apiKey.trim().length > 0) {
      updatePayload.encrypted_api_key = encryptSecret(body.apiKey.trim());
      updatePayload.key_hint = maskSecret(body.apiKey.trim());
    }

    const { error } = await supabase
      .from("org_connectors")
      .upsert(updatePayload, { onConflict: "organization_id" });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog({
      action: "CONNECTOR_UPDATED",
      entityType: "org_connectors",
      entityId: body.id,
      organizationSlug: body.slug ?? null,
      details: {
        adapterType: body.adapterType,
        writeEnabled: Boolean(body.writeEnabled),
        keyUpdated: Boolean(body.apiKey),
      },
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
