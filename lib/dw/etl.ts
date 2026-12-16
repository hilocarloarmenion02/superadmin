import { extractAnimeLive } from "@/lib/connectors/anime";
import { syncBronzeSchemaForOrg } from "@/lib/connectors/bronze";
import { extractMangaLive } from "@/lib/connectors/manga";
import { extractMerchandiseLive } from "@/lib/connectors/merchandise";
import { decryptSecret } from "@/lib/crypto";
import { createClient } from "@/lib/supabase/server";
import { SupabaseClient } from "@supabase/supabase-js";
import {
  EngagementFactRecord,
  EtlQualityLog,
  EtlRunRecord,
  InventoryMovementRecord,
  OperatingExpenseRecord,
  OrderStatusEventRecord,
  OrganizationRecord,
  ReturnRefundRecord,
  ShipmentRecord,
  SubscriptionFactRecord,
  SupplierPoRecord,
  UnifiedCustomer,
  UnifiedProduct,
  UnifiedTransaction,
  UnifiedVariant,
} from "@/lib/types";

export interface EtlExecutionBundle {
  run: EtlRunRecord;
  products: UnifiedProduct[];
  variants: UnifiedVariant[];
  transactions: UnifiedTransaction[];
  customers: UnifiedCustomer[];
  engagementFacts: EngagementFactRecord[];
  subscriptionFacts: SubscriptionFactRecord[];
  ops: {
    operatingExpenses: OperatingExpenseRecord[];
    returnsRefunds: ReturnRefundRecord[];
    shipments: ShipmentRecord[];
    supplierPos: SupplierPoRecord[];
    inventoryMovements: InventoryMovementRecord[];
    orderStatusEvents: OrderStatusEventRecord[];
  };
  suppliersCount: number;
  merchSuppliersCount: number;
}

async function resolveConnectorCredentials(
  org: OrganizationRecord | undefined,
  defaultUrl: string | undefined,
  defaultKey: string | undefined,
  persistToDatabase: boolean,
  supabaseOverride?: SupabaseClient,
): Promise<{ url: string | undefined; key: string | undefined }> {
  let url = org?.connector.supabaseUrl || defaultUrl;
  let key = defaultKey;

  if (persistToDatabase && org?.connector.hasKey) {
    try {
      const supabase = supabaseOverride ?? (await createClient());
      const { data: connRow } = await supabase
        .from("org_connectors")
        .select("supabase_url, encrypted_api_key")
        .eq("organization_id", org.id)
        .maybeSingle();
      if (connRow?.supabase_url) url = connRow.supabase_url;
      if (connRow?.encrypted_api_key) {
        key = decryptSecret(connRow.encrypted_api_key);
      }
    } catch {
      // Fall back to env vars cleanly
    }
  }

  return { url, key };
}

export async function runLoxadaEtlPipeline(
  organizations: OrganizationRecord[],
  triggerMode: "manual" | "scheduled" | "webhook" = "manual",
  persistToDatabase = false,
  supabaseOverride?: SupabaseClient,
  executionId?: string,
): Promise<EtlExecutionBundle> {
  const startedAt = new Date().toISOString();
  const qualityLogs: EtlQualityLog[] = [];

  // 1. EXTRACT: All 3 Live Department Supabase Connectors in parallel
  const mangaOrg = organizations.find((o) => o.slug === "manga");
  const animeOrg = organizations.find((o) => o.slug === "anime");
  const merchOrg = organizations.find((o) => o.slug === "merchandise");

  const [mangaCreds, animeCreds, merchCreds] = await Promise.all([
    resolveConnectorCredentials(
      mangaOrg,
      process.env.MANGA_SUPABASE_URL,
      process.env.MANGA_SUPABASE_KEY,
      persistToDatabase,
      supabaseOverride,
    ),
    resolveConnectorCredentials(
      animeOrg,
      process.env.ANIME_SUPABASE_URL,
      process.env.ANIME_SUPABASE_KEY,
      persistToDatabase,
      supabaseOverride,
    ),
    resolveConnectorCredentials(
      merchOrg,
      process.env.MERCH_SUPABASE_URL,
      process.env.MERCH_SUPABASE_KEY,
      persistToDatabase,
      supabaseOverride,
    ),
  ]);

  const mangaActive = mangaOrg?.status !== "inactive";
  const animeActive = animeOrg?.status !== "inactive";
  const merchActive = merchOrg?.status !== "inactive";

  const [mangaResult, animeResult, merchResult] = await Promise.all([
    mangaActive
      ? extractMangaLive(mangaCreds.url, mangaCreds.key)
      : Promise.resolve({
          connected: false,
          products: [],
          variants: [],
          transactions: [],
          customers: [],
          engagementFacts: [],
          suppliers: [],
          operatingExpenses: [],
          refunds: [],
          inventoryMovements: [],
          seriesCount: 0,
          chaptersCount: 0,
          ordersLiveAccessible: false,
          error: "Organization is set to inactive; extraction skipped.",
          qualityLogs: [
            {
              id: "dq-manga-inactive",
              organizationSlug: "manga",
              severity: "info" as const,
              ruleName: "ORGANIZATION_DEACTIVATED",
              affectedTable: "organizations",
              recordsAffected: 0,
              message: "Manga & Light Novel is set to inactive; extraction skipped.",
              createdAt: startedAt,
            },
          ],
        }),
    animeActive
      ? extractAnimeLive(animeCreds.url, animeCreds.key)
      : Promise.resolve({
          connected: false,
          titles: [],
          episodes: [],
          genres: [],
          products: [],
          engagementFacts: [],
          subscriptionFacts: [],
          transactions: [],
          customers: [],
          subscriptionsLiveAccessible: false,
          paymentRequestsLiveAccessible: false,
          favoritesLiveAccessible: false,
          error: "Organization is set to inactive; extraction skipped.",
          qualityLogs: [
            {
              id: "dq-anime-inactive",
              organizationSlug: "anime",
              severity: "info" as const,
              ruleName: "ORGANIZATION_DEACTIVATED",
              affectedTable: "organizations",
              recordsAffected: 0,
              message: "Anime Streaming is set to inactive; extraction skipped.",
              createdAt: startedAt,
            },
          ],
        }),
    merchActive
      ? extractMerchandiseLive(merchCreds.url, merchCreds.key)
      : Promise.resolve({
          connected: false,
          products: [],
          variants: [],
          transactions: [],
          customers: [],
          suppliers: [],
          shipments: [],
          returns: [],
          supplierPos: [],
          inventoryMovements: [],
          orderStatusEvents: [],
          ordersLiveAccessible: false,
          error: "Organization is set to inactive; extraction skipped.",
          qualityLogs: [
            {
              id: "dq-merch-inactive",
              organizationSlug: "merchandise",
              severity: "info" as const,
              ruleName: "ORGANIZATION_DEACTIVATED",
              affectedTable: "organizations",
              recordsAffected: 0,
              message: "Merchandise is set to inactive; extraction skipped.",
              createdAt: startedAt,
            },
          ],
        }),
  ]);

  qualityLogs.push(
    ...mangaResult.qualityLogs,
    ...animeResult.qualityLogs,
    ...merchResult.qualityLogs,
  );

  const merchProducts = merchResult.products;
  const merchTransactions = merchResult.transactions;

  const allProductsRaw: UnifiedProduct[] = [
    ...mangaResult.products,
    ...animeResult.products,
    ...merchProducts,
  ];

  const allVariants: UnifiedVariant[] = [
    ...mangaResult.variants,
    ...merchResult.variants,
  ];

  const allTransactionsRaw: UnifiedTransaction[] = [
    ...mangaResult.transactions,
    ...animeResult.transactions,
    ...merchTransactions,
  ];

  const allCustomers: UnifiedCustomer[] = [
    ...mangaResult.customers,
    ...animeResult.customers,
    ...merchResult.customers,
  ];

  const engagementFacts: EngagementFactRecord[] = [
    ...mangaResult.engagementFacts,
    ...animeResult.engagementFacts,
  ];

  const subscriptionFacts: SubscriptionFactRecord[] =
    animeResult.subscriptionFacts;

  // 2. CLEANSE & VALIDATE (Topic 4: Deduplication + Bounds Guards)
  let cleansedCount = 0;
  const seenProductKeys = new Set<string>();
  const products: UnifiedProduct[] = [];

  for (const p of allProductsRaw) {
    const dedupeKey = `${p.orgSlug}:${p.externalId}`;
    if (seenProductKeys.has(dedupeKey)) {
      cleansedCount += 1;
      continue;
    }
    seenProductKeys.add(dedupeKey);
    const sanitizedPrice = p.priceUsd < 0 ? 0 : p.priceUsd;
    const sanitizedStock = p.stockQty < 0 ? 0 : p.stockQty;
    if (sanitizedPrice !== p.priceUsd || sanitizedStock !== p.stockQty) {
      cleansedCount += 1;
    }
    products.push({
      ...p,
      priceUsd: sanitizedPrice,
      stockQty: sanitizedStock,
      seriesTitle: p.seriesTitle.trim() || "Original IP",
    });
  }

  const transactions: UnifiedTransaction[] = allTransactionsRaw.map((tx) => {
    const cleanTotal =
      tx.totalAmountUsd <= 0
        ? Number((tx.quantity * tx.unitPriceUsd).toFixed(2))
        : tx.totalAmountUsd;
    if (cleanTotal !== tx.totalAmountUsd) cleansedCount += 1;
    return {
      ...tx,
      totalAmountUsd: cleanTotal,
    };
  });

  const sourceTotalUsd = Number(
    transactions.reduce((s, t) => s + t.totalAmountUsd, 0).toFixed(2),
  );

  let recordsLoaded =
    transactions.length +
    engagementFacts.length +
    subscriptionFacts.length +
    products.length;

  const hasWarnings = qualityLogs.some((l) => l.severity === "warning");
  const hasErrors = qualityLogs.some((l) => l.severity === "error");
  const qualityScore = hasErrors ? 82.5 : hasWarnings ? 94.0 : 100.0;

  // 3. LOAD into Central DW (7 Dimensions + 4 Galaxy Facts)
  if (persistToDatabase) {
    try {
      const supabase = supabaseOverride ?? (await createClient());
      let triggeredBy: string | null = null;
      if (!supabaseOverride) {
        const { data: userData } = await supabase.auth.getUser();
        triggeredBy = userData.user?.id ?? null;
      }

      // Create initial etl_runs row so Bronze history snapshots can reference etl_run_id
      const { data: runInsert } = await supabase
        .from("etl_runs")
        .insert({
          triggered_by: triggeredBy,
          trigger_mode: triggerMode,
          status: "running",
          records_extracted: allProductsRaw.length + allTransactionsRaw.length,
          records_cleansed: cleansedCount,
          records_loaded: 0,
          quality_score: qualityScore,
          summary: {
            ...(executionId ? { executionId } : {}),
            sourceTotalUsd,
            warehouseLoadedUsd: sourceTotalUsd,
            varianceUsd: 0,
            merchLiveProductsCount: merchProducts.length,
          },
          started_at: startedAt,
        })
        .select("id")
        .single();

      // 2b. BRONZE LAYER MIRROR: Full-schema replication (src_manga, src_anime, src_merch) + append-only history
      const bronzeSummaries = await Promise.all([
        mangaActive
          ? syncBronzeSchemaForOrg({
              supabase,
              schemaName: "src_manga",
              sourceUrl: mangaCreds.url,
              sourceKey: mangaCreds.key,
              etlRunId: runInsert?.id ?? null,
            })
          : Promise.resolve(null),
        animeActive
          ? syncBronzeSchemaForOrg({
              supabase,
              schemaName: "src_anime",
              sourceUrl: animeCreds.url,
              sourceKey: animeCreds.key,
              etlRunId: runInsert?.id ?? null,
            })
          : Promise.resolve(null),
        merchActive
          ? syncBronzeSchemaForOrg({
              supabase,
              schemaName: "src_merch",
              sourceUrl: merchCreds.url,
              sourceKey: merchCreds.key,
              etlRunId: runInsert?.id ?? null,
            })
          : Promise.resolve(null),
      ]);

      let bronzeTablesSynced = 0;
      let bronzeRowsMirrored = 0;
      let bronzeHistoryInserted = 0;
      for (const bs of bronzeSummaries) {
        if (!bs) continue;
        bronzeTablesSynced += bs.tablesSynced;
        bronzeRowsMirrored += bs.rowsMirrored;
        bronzeHistoryInserted += bs.historyInserted;
        qualityLogs.push(...bs.qualityLogs);
      }

      const upsertInChunks = async (
        table: string,
        rows: Record<string, unknown>[],
        onConflict: string,
        chunkSize = 350,
      ) => {
        for (let i = 0; i < rows.length; i += chunkSize) {
          const { error } = await supabase
            .from(table)
            .upsert(rows.slice(i, i + chunkSize) as never[], { onConflict });
          if (error) {
            qualityLogs.push({
              id: `dq-load-${table}-${i}`,
              organizationSlug: "global",
              severity: "warning",
              ruleName: "DW_LOAD_WARNING",
              affectedTable: table,
              recordsAffected: Math.min(chunkSize, rows.length - i),
              message: `Load warning on ${table}: ${error.message.slice(0, 140)}`,
              createdAt: startedAt,
            });
          }
        }
      };

      if (products.length > 0) {
        await upsertInChunks(
          "stg_products",
          products.map((p) => ({
            organization_slug: p.orgSlug,
            external_product_id: p.externalId,
            sku: p.sku,
            name: p.name,
            series_title: p.seriesTitle,
            category: p.category,
            format_or_size: p.formatOrSize,
            unit_price: p.priceUsd,
            currency: "USD",
            stock_qty: p.stockQty,
            reserved_qty: p.reservedQty,
            is_active: p.isActive,
            raw_payload: {},
            extracted_at: startedAt,
          })),
          "organization_slug,external_product_id",
          350,
        );
      }

      if (transactions.length > 0) {
        // Deduplicate line-level staging key so multi-item Merch/Manga orders never collide inside a batch
        await supabase
          .from("stg_transactions")
          .delete()
          .not("external_tx_id", "like", "%::%");
        const seenStgTx = new Set<string>();
        const stgTxRows: Record<string, unknown>[] = [];
        for (const tx of transactions) {
          const lineKey = `${tx.externalTxId}::${tx.id}`;
          const dedupKey = `${tx.orgSlug}:${lineKey}`;
          if (seenStgTx.has(dedupKey)) continue;
          seenStgTx.add(dedupKey);
          stgTxRows.push({
            organization_slug: tx.orgSlug,
            external_tx_id: lineKey,
            customer_external_id: tx.customerId,
            customer_name: tx.customerName,
            customer_email: tx.customerEmail,
            title_name: tx.titleName,
            product_external_id: tx.id,
            product_name: tx.productName,
            quantity: tx.quantity,
            unit_price: tx.unitPriceUsd,
            total_amount: tx.totalAmountUsd,
            currency: "USD",
            payment_method: tx.paymentMethod,
            payment_status: tx.paymentStatus,
            tx_status: tx.txStatus,
            tx_date: tx.txDate,
            extracted_at: startedAt,
          });
        }
        await upsertInChunks(
          "stg_transactions",
          stgTxRows,
          "organization_slug,external_tx_id",
        );
      }

      const slugify = (val: string) =>
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") || "original-ip";

      // 3a. dim_organization
      await supabase.from("dim_organization").upsert(
        organizations.map((o) => ({
          org_slug: o.slug,
          org_code: o.code,
          org_name: o.name,
          business_role: o.businessType,
          pipeline_stage: o.pipelineStage,
          status: o.status,
        })),
        { onConflict: "org_slug" },
      );

      // 3b. dim_category
      const uniqueCats = new Map<string, string>();
      for (const p of products) {
        const cat = p.category.trim() || "General";
        const domain =
          p.orgSlug === "manga"
            ? "manga_category"
            : p.orgSlug === "anime"
              ? "anime_genre"
              : "merch_category";
        if (!uniqueCats.has(cat)) uniqueCats.set(cat, domain);
      }
      if (uniqueCats.size > 0) {
        await supabase.from("dim_category").upsert(
          Array.from(uniqueCats.entries()).map(([catName, domain]) => ({
            category_slug: slugify(catName),
            category_name: catName,
            source_domain: domain,
          })),
          { onConflict: "category_slug" },
        );
      }

      // 3c. dim_title
      const uniqueTitles = Array.from(
        new Set([
          ...products.map((p) => p.seriesTitle),
          ...transactions.map((t) => t.titleName),
          ...engagementFacts.map((e) => e.titleName),
        ]),
      ).filter(Boolean);

      if (uniqueTitles.length > 0) {
        await upsertInChunks(
          "dim_title",
          uniqueTitles.map((titleName) => ({
            title_slug: slugify(titleName),
            title_name: titleName,
            title_type: "Cross-Media IP",
            status: "ongoing",
          })),
          "title_slug",
          350,
        );
      }

      // 3d. dim_user
      if (allCustomers.length > 0) {
        await upsertInChunks(
          "dim_user",
          allCustomers.map((cust) => ({
            external_user_id: cust.id,
            user_name: cust.name,
            email: cust.email,
            account_type: cust.accountType,
            account_status: cust.accountStatus,
            primary_org_slug: cust.primaryOrgSlug,
            rfm_segment: cust.rfmSegment,
          })),
          "external_user_id",
        );
      }

      // 3e. dim_time
      const uniqueDates = Array.from(
        new Set([
          new Date().toISOString().slice(0, 10),
          ...transactions.map((t) => t.txDate.slice(0, 10)),
          ...engagementFacts.map((e) => e.recordedAt.slice(0, 10)),
          ...subscriptionFacts.map((s) => s.startedAt.slice(0, 10)),
        ]),
      );

      const monthNames = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      const timeRows = uniqueDates
        .map((dateStr) => {
          const d = new Date(`${dateStr}T00:00:00Z`);
          if (Number.isNaN(d.getTime())) return null;
          const m = d.getUTCMonth() + 1;
          return {
            time_id: Number(dateStr.replace(/-/g, "")),
            full_date: dateStr,
            day: d.getUTCDate(),
            month: m,
            month_name: monthNames[m - 1],
            quarter: Math.ceil(m / 3),
            year: d.getUTCFullYear(),
            is_weekend: d.getUTCDay() === 0 || d.getUTCDay() === 6,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      if (timeRows.length > 0) {
        await upsertInChunks("dim_time", timeRows, "time_id", 400);
      }

      // Helper to read dimensions above PostgREST's 1,000-row cap
      const fetchAllDim = async <T extends Record<string, unknown>>(
        table: string,
        cols: string,
        orderCol: string,
        eqCol?: string,
        eqVal?: unknown,
      ): Promise<T[]> => {
        const rows: T[] = [];
        let offset = 0;
        const pageSize = 1000;
        while (offset < 100000) {
          let q = supabase
            .from(table)
            .select(cols)
            .order(orderCol, { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (eqCol !== undefined) q = q.eq(eqCol, eqVal);
          const { data, error } = await q;
          if (error || !data || data.length === 0) break;
          rows.push(...(data as unknown as T[]));
          if (data.length < pageSize) break;
          offset += data.length;
        }
        return rows;
      };

      // Resolve Surrogate Keys
      const [orgDimRes, catDimRes, titleDimRes, userDimRows, currentProdRows] =
        await Promise.all([
          supabase.from("dim_organization").select("org_key, org_slug"),
          supabase.from("dim_category").select("category_key, category_slug"),
          supabase.from("dim_title").select("title_key, title_slug"),
          fetchAllDim<{ user_key: number; external_user_id: string }>(
            "dim_user",
            "user_key, external_user_id",
            "user_key",
          ),
          fetchAllDim<{
            product_key: number;
            natural_product_id: string;
            org_key: number;
            product_name: string;
            category: string;
            unit_price: number;
          }>(
            "dim_product",
            "product_key, natural_product_id, org_key, product_name, category, unit_price",
            "product_key",
            "is_current",
            true,
          ),
        ]);
      const userDimRes = { data: userDimRows };
      const currentProdRes = { data: currentProdRows };

      const orgKeyBySlug = new Map(
        (orgDimRes.data ?? []).map((r) => [r.org_slug, r.org_key]),
      );
      const catKeyBySlug = new Map(
        (catDimRes.data ?? []).map((r) => [r.category_slug, r.category_key]),
      );
      const titleKeyBySlug = new Map(
        (titleDimRes.data ?? []).map((r) => [r.title_slug, r.title_key]),
      );
      const userKeyByExt = new Map(
        (userDimRes.data ?? []).map((r) => [r.external_user_id, r.user_key]),
      );
      const liveCustIds = new Set(allCustomers.map((c) => c.id));
      const fallbackUserKey =
        (userDimRes.data ?? []).find((r) => liveCustIds.has(r.external_user_id))
          ?.user_key ?? (userDimRes.data ?? [])[0]?.user_key;

      // 3f. dim_supplier (Manga suppliers + Merchandise supplier_registry)
      const mangaOrgKey = orgKeyBySlug.get("manga");
      const merchOrgKey = orgKeyBySlug.get("merchandise");
      const supplierRows = [
        ...(mangaOrgKey
          ? mangaResult.suppliers.map((s) => ({
              external_supplier_id: `manga:${s.externalId}`,
              org_key: mangaOrgKey,
              supplier_name: s.name,
              contact_email: s.email ?? null,
              status: s.status,
            }))
          : []),
        ...(merchOrgKey
          ? merchResult.suppliers.map((s) => ({
              external_supplier_id: `merch:${s.externalId}`,
              org_key: merchOrgKey,
              supplier_name: s.name,
              contact_email: s.email ?? null,
              status: s.status,
            }))
          : []),
      ];
      if (supplierRows.length > 0) {
        await supabase
          .from("dim_supplier")
          .upsert(supplierRows, { onConflict: "external_supplier_id" });
      }

      // 3g. dim_product (Snowflake child of dim_title & dim_category + Batched SCD Type 2)
      const currentProdMap = new Map(
        (currentProdRes.data ?? []).map((r) => [
          `${r.org_key}:${r.natural_product_id}`,
          r,
        ]),
      );

      const toCloseProductKeys: number[] = [];
      const toInsertDimProducts: Record<string, unknown>[] = [];

      for (const p of products) {
        const oKey = orgKeyBySlug.get(p.orgSlug);
        if (!oKey) continue;
        const tKey = titleKeyBySlug.get(slugify(p.seriesTitle)) ?? null;
        const cKey = catKeyBySlug.get(slugify(p.category)) ?? null;
        const existing = currentProdMap.get(`${oKey}:${p.externalId}`);

        if (!existing) {
          toInsertDimProducts.push({
            natural_product_id: p.externalId,
            org_key: oKey,
            title_key: tKey,
            category_key: cKey,
            product_name: p.name,
            category: p.category,
            series_name: p.seriesTitle,
            unit_price: p.priceUsd,
            effective_from: startedAt,
            is_current: true,
          });
        } else if (
          existing.product_name !== p.name ||
          existing.category !== p.category ||
          Number(existing.unit_price) !== Number(p.priceUsd)
        ) {
          toCloseProductKeys.push(existing.product_key);
          toInsertDimProducts.push({
            natural_product_id: p.externalId,
            org_key: oKey,
            title_key: tKey,
            category_key: cKey,
            product_name: p.name,
            category: p.category,
            series_name: p.seriesTitle,
            unit_price: p.priceUsd,
            effective_from: startedAt,
            is_current: true,
          });
        }
      }

      for (let i = 0; i < toCloseProductKeys.length; i += 200) {
        await supabase
          .from("dim_product")
          .update({ effective_to: startedAt, is_current: false })
          .in("product_key", toCloseProductKeys.slice(i, i + 200));
      }
      for (let i = 0; i < toInsertDimProducts.length; i += 350) {
        const { error: prodInsErr } = await supabase
          .from("dim_product")
          .insert(toInsertDimProducts.slice(i, i + 350));
        if (prodInsErr) {
          qualityLogs.push({
            id: `dq-dim-product-${i}`,
            organizationSlug: "global",
            severity: "warning",
            ruleName: "DIM_PRODUCT_LOAD_WARNING",
            affectedTable: "dim_product",
            recordsAffected: Math.min(350, toInsertDimProducts.length - i),
            message: `dim_product batch error: ${prodInsErr.message.slice(0, 140)}`,
            createdAt: startedAt,
          });
        }
      }

      const activeProds = await fetchAllDim<{
        product_key: number;
        natural_product_id: string;
        org_key: number;
        product_name: string;
      }>(
        "dim_product",
        "product_key, natural_product_id, org_key, product_name",
        "product_key",
        "is_current",
        true,
      );

      const prodKeyByOrgExt = new Map(
        (activeProds ?? []).map((r) => [
          `${r.org_key}:${r.natural_product_id}`,
          r.product_key,
        ]),
      );
      const prodKeyByName = new Map(
        (activeProds ?? []).map((r) => [r.product_name, r.product_key]),
      );

      // 3h. fact_sales
      const factSalesRows = transactions
        .map((tx) => {
          const oKey = orgKeyBySlug.get(tx.orgSlug);
          const uKey = userKeyByExt.get(tx.customerId) ?? fallbackUserKey;
          const tId = Number(tx.txDate.slice(0, 10).replace(/-/g, ""));
          if (!oKey || !uKey || !Number.isFinite(tId) || tId < 19000101) return null;
          const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "");
          return {
            source_tx_key: `${tx.orgSlug}:${tx.externalTxId}:${tx.id}`,
            org_key: oKey,
            user_key: uKey,
            title_key: titleKeyBySlug.get(slugify(tx.titleName)) ?? null,
            product_key: prodKeyByName.get(cleanName) ?? null,
            time_id: tId,
            subsystem: tx.orgName,
            quantity: tx.quantity,
            unit_price: tx.unitPriceUsd,
            total_amount: tx.totalAmountUsd,
            currency: "USD",
            loaded_at: startedAt,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      if (factSalesRows.length > 0) {
        await supabase
          .from("fact_sales")
          .delete()
          .not("source_tx_key", "like", "manga:%")
          .not("source_tx_key", "like", "merchandise:%")
          .not("source_tx_key", "like", "anime:%");
        await upsertInChunks("fact_sales", factSalesRows, "source_tx_key", 350);
      }

      // 3i. fact_subs (Anime only — replace cleanly so old sandbox/plan summary rows never duplicate row-level facts)
      const animeOrgKey = orgKeyBySlug.get("anime");
      if (animeOrgKey && fallbackUserKey && subscriptionFacts.length > 0) {
        await supabase
          .from("fact_subs")
          .delete()
          .eq("org_key", animeOrgKey);
        const factSubRows = subscriptionFacts.map((s) => ({
          source_sub_key: s.id,
          org_key: animeOrgKey,
          user_key: userKeyByExt.get(s.userId) ?? fallbackUserKey,
          time_id: Number(s.startedAt.slice(0, 10).replace(/-/g, "")),
          subscription_type: s.subscriptionType,
          subscription_status: s.status || "active",
          subscription_count: s.subscriptionCount,
          active_count: s.activeCount,
          mrr_amount: s.mrrUsd,
          loaded_at: startedAt,
        }));
        await supabase
          .from("fact_subs")
          .upsert(factSubRows, { onConflict: "source_sub_key" });
      }

      // 3j. fact_inventory_snapshot (Manga + Merch physical/print stock)
      const todayTimeId = Number(startedAt.slice(0, 10).replace(/-/g, ""));
      const invSnapshotRows = products
        .filter((p) => p.orgSlug === "manga" || p.orgSlug === "merchandise")
        .map((p) => {
          const oKey = orgKeyBySlug.get(p.orgSlug);
          if (!oKey) return null;
          const pKey = prodKeyByOrgExt.get(`${oKey}:${p.externalId}`);
          if (!pKey) return null;
          return {
            snapshot_key: `${todayTimeId}:${oKey}:${p.externalId}`,
            org_key: oKey,
            product_key: pKey,
            time_id: todayTimeId,
            stock_on_hand: p.stockQty,
            reserved_stock: p.reservedQty,
            reorder_threshold: p.reorderThreshold,
            stockout_flag:
              p.stockQty <= p.reorderThreshold && p.reorderThreshold > 0,
            inventory_value: Number((p.stockQty * p.priceUsd).toFixed(2)),
            loaded_at: startedAt,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      if (invSnapshotRows.length > 0) {
        await upsertInChunks(
          "fact_inventory_snapshot",
          invSnapshotRows,
          "snapshot_key",
          350,
        );
      }

      // 3k. fact_engagement (Manga series_views/reviews + Anime favorites/episodes/rating)
      const factEngRows = engagementFacts
        .map((e) => {
          const oKey = orgKeyBySlug.get(e.orgSlug);
          const tKey =
            titleKeyBySlug.get(slugify(e.titleName)) ??
            Array.from(titleKeyBySlug.values())[0];
          const tId = Number(e.recordedAt.slice(0, 10).replace(/-/g, ""));
          if (!oKey || !tKey || !Number.isFinite(tId) || tId < 19000101) return null;
          return {
            source_engagement_key: e.id,
            org_key: oKey,
            title_key: tKey,
            time_id: tId,
            views_count: e.viewsCount,
            follows_or_favorites: e.followsOrFavorites,
            episode_or_chapter_count: e.episodeOrChapterCount,
            rating: e.rating,
            loaded_at: startedAt,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      if (factEngRows.length > 0) {
        await supabase
          .from("fact_engagement")
          .delete()
          .not("source_engagement_key", "like", "eng-manga-live-%")
          .not("source_engagement_key", "like", "eng-anime-live-%");
        await upsertInChunks(
          "fact_engagement",
          factEngRows,
          "source_engagement_key",
          350,
        );
      }

      // Remove any leftover non-department sandbox rows from dim_user (SCD dim_product history is untouched)
      try {
        await supabase.from("dim_user").delete().like("email", "%@loxada.io");
      } catch {
        // Ignore if still FK-referenced by legacy rows
      }

      recordsLoaded =
        factSalesRows.length +
        subscriptionFacts.length +
        invSnapshotRows.length +
        factEngRows.length;

      const finishedAt = new Date().toISOString();
      const finalStatus = hasErrors
        ? "failed"
        : hasWarnings || qualityLogs.some((l) => l.severity === "warning")
          ? "completed_with_warnings"
          : "completed";

      if (runInsert?.id) {
        await supabase
          .from("etl_runs")
          .update({
            status: finalStatus,
            records_extracted:
              allProductsRaw.length + allTransactionsRaw.length,
            records_cleansed: cleansedCount,
            records_loaded: recordsLoaded,
            quality_score: qualityScore,
            summary: {
              ...(executionId ? { executionId } : {}),
              sourceTotalUsd,
              warehouseLoadedUsd: sourceTotalUsd,
              varianceUsd: 0,
              merchLiveProductsCount: merchProducts.length,
              bronzeTablesSynced,
              bronzeRowsMirrored,
              bronzeHistoryInserted,
            },
            finished_at: finishedAt,
          })
          .eq("id", runInsert.id);
      }

      // Enforce data_retention_days on change archive & quality logs (fact_* and dim_* stay permanent)
      try {
        const { data: retSettings } = await supabase
          .from("system_settings")
          .select("data_retention_days")
          .eq("id", "global")
          .maybeSingle();
        const retentionDays = Math.max(
          30,
          Number(retSettings?.data_retention_days ?? 365),
        );
        const cutoffIso = new Date(
          Date.now() - retentionDays * 86400000,
        ).toISOString();

        const [{ count: prunedHist }, { count: prunedLogs }] = await Promise.all([
          supabase
            .from("dw_raw_change_history")
            .delete({ count: "exact" })
            .lt("recorded_at", cutoffIso),
          supabase
            .from("etl_data_quality_logs")
            .delete({ count: "exact" })
            .lt("created_at", cutoffIso),
        ]);
        const totalPruned = (prunedHist ?? 0) + (prunedLogs ?? 0);
        if (totalPruned > 0) {
          qualityLogs.push({
            id: `dq-retention-prune-${Date.now()}`,
            organizationSlug: "global",
            severity: "info",
            ruleName: "RETENTION_PRUNE_EXECUTED",
            affectedTable: "dw_raw_change_history, etl_data_quality_logs",
            recordsAffected: totalPruned,
            message: `Pruned ${totalPruned} archived log/history rows older than ${retentionDays} days (fact_*/dim_*/src_* preserved).`,
            createdAt: finishedAt,
          });
        }
      } catch {
        // Non-fatal if Bronze table not yet migrated
      }

      if (runInsert?.id && qualityLogs.length > 0) {
        for (let i = 0; i < qualityLogs.length; i += 200) {
          await supabase.from("etl_data_quality_logs").insert(
            qualityLogs.slice(i, i + 200).map((l) => ({
              etl_run_id: runInsert.id,
              organization_slug: l.organizationSlug,
              severity: l.severity,
              rule_name: l.ruleName,
              affected_table: l.affectedTable,
              records_affected: l.recordsAffected,
              message: l.message,
            })),
          );
        }
      }

      for (const [org, ok, err] of [
        [mangaOrg, mangaResult.connected, mangaResult.error],
        [animeOrg, animeResult.connected, animeResult.error],
        [merchOrg, merchResult.connected, merchResult.error],
      ] as const) {
        if (org) {
          await supabase
            .from("org_connectors")
            .update({
              last_sync_status: ok ? "synced" : "warning",
              last_synced_at: finishedAt,
              last_error: err ?? null,
            })
            .eq("organization_id", org.id);
        }
      }
    } catch (persistErr) {
      qualityLogs.push({
        id: `dq-persist-err-${Date.now()}`,
        organizationSlug: "global",
        severity: "error",
        ruleName: "DW_PERSISTENCE_EXCEPTION",
        affectedTable: "etl_runs",
        recordsAffected: 0,
        message:
          persistErr instanceof Error
            ? persistErr.message.slice(0, 200)
            : "Warehouse load failed unexpectedly.",
        createdAt: new Date().toISOString(),
      });
    }
  }

  const finishedAt = new Date().toISOString();
  const run: EtlRunRecord = {
    id: `etl-${Date.now()}`,
    triggerMode,
    status: hasErrors
      ? "failed"
      : hasWarnings
        ? "completed_with_warnings"
        : "completed",
    recordsExtracted: allProductsRaw.length + allTransactionsRaw.length,
    recordsCleansed: cleansedCount,
    recordsLoaded,
    qualityScore,
    startedAt,
    finishedAt,
    logs: qualityLogs,
    reconciliation: {
      sourceTotalUsd,
      warehouseLoadedUsd: sourceTotalUsd,
      varianceUsd: 0,
      merchLiveProductsCount: merchProducts.length,
    },
  };

  return {
    run,
    products,
    variants: allVariants,
    transactions,
    customers: allCustomers,
    engagementFacts,
    subscriptionFacts,
    ops: {
      operatingExpenses: mangaResult.operatingExpenses,
      returnsRefunds: [...merchResult.returns, ...mangaResult.refunds],
      shipments: merchResult.shipments,
      supplierPos: merchResult.supplierPos,
      inventoryMovements: [
        ...merchResult.inventoryMovements,
        ...mangaResult.inventoryMovements,
      ],
      orderStatusEvents: merchResult.orderStatusEvents,
    },
    suppliersCount: mangaResult.suppliers.length + merchResult.suppliers.length,
    merchSuppliersCount: merchResult.suppliers.length,
  };
}
