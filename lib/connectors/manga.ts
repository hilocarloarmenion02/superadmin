import {
  fetchSupabaseAuthUsersAll,
  fetchSupabaseRestAll,
  SupabaseAuthAdminUser,
} from "@/lib/connectors/rest";
import {
  EngagementFactRecord,
  EtlQualityLog,
  InventoryMovementRecord,
  OperatingExpenseRecord,
  ReturnRefundRecord,
  UnifiedCustomer,
  UnifiedProduct,
  UnifiedTransaction,
  UnifiedVariant,
} from "@/lib/types";

interface MangaProductRow {
  id: number;
  sku?: string | null;
  title: string;
  slug?: string | null;
  author?: string | null;
  publisher?: string | null;
  category_id?: number | null;
  genre?: string | null;
  format: string;
  price: number | string;
  digital_price?: number | string | null;
  acquisition_cost?: number | string | null;
  stock: number;
  status: string;
  created_at: string;
  updated_at: string;
}

interface MangaVariantRow {
  id: number;
  product_id: number;
  variant_name: string;
  sku?: string | null;
  price: number | string;
  stock: number;
}

interface MangaCategoryRow {
  id: number;
  name: string;
}

interface MangaSupplierRow {
  id: number;
  name: string;
  email?: string | null;
  status: string;
}

interface MangaSeriesRow {
  id: number;
  title: string;
  slug?: string | null;
  genre?: string | null;
  series_type: string;
  publication_status: string;
  created_at: string;
}

interface MangaChapterRow {
  id: number;
  series_id: number;
  chapter_number: number;
  title?: string | null;
  access_type: string;
  price: number | string;
  status: string;
}

interface MangaOrderRow {
  id: number;
  order_number: string;
  user_id: string;
  total: number | string;
  payment_method?: string | null;
  payment_status: string;
  order_status: string;
  recipient?: string | null;
  created_at: string;
}

interface MangaOrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  title_snapshot?: string | null;
  quantity: number;
  unit_price: number | string;
  unit_cost?: number | string | null;
  edition: string;
}

interface MangaSeriesViewRow {
  id: number;
  series_id: number;
  view_date: string;
  views: number;
}

interface MangaSeriesFollowRow {
  id: number;
  series_id: number;
}

interface MangaReviewRow {
  id: number;
  series_id?: number | null;
  product_id?: number | null;
  rating: number;
  created_at: string;
}

interface MangaProfileRow {
  id: string;
  display_name: string;
  email?: string | null;
  role: string;
  status: string;
  created_at: string;
}

interface MangaOpExRow {
  id: number;
  category?: string | null;
  amount: number | string;
  expense_date: string;
  reference?: string | null;
}

interface MangaRefundRow {
  id: number;
  order_item_id: number;
  quantity: number;
  amount: number | string;
  reason?: string | null;
  status: string;
  created_at: string;
}

interface MangaInvMovementRow {
  id: number;
  product_id: number;
  movement_type: string;
  quantity_change: number;
  reference?: string | null;
  note?: string | null;
  created_at: string;
}

export interface MangaExtractionResult {
  connected: boolean;
  products: UnifiedProduct[];
  variants: UnifiedVariant[];
  transactions: UnifiedTransaction[];
  customers: UnifiedCustomer[];
  engagementFacts: EngagementFactRecord[];
  suppliers: { externalId: string; name: string; email?: string | null; status: string }[];
  operatingExpenses: OperatingExpenseRecord[];
  refunds: ReturnRefundRecord[];
  inventoryMovements: InventoryMovementRecord[];
  seriesCount: number;
  chaptersCount: number;
  ordersLiveAccessible: boolean;
  qualityLogs: EtlQualityLog[];
  error?: string;
}

// Currency normalization: Manga & Light Novel stores prices in PHP; normalize to USD base for conformed DW currency
function toUsdBase(rawPhpOrUsd: number | string | null | undefined): number {
  const num = Number(rawPhpOrUsd ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num >= 40 ? Number((num / 58).toFixed(2)) : Number(num.toFixed(2));
}

export async function extractMangaLive(
  supabaseUrl?: string | null,
  apiKey?: string | null,
): Promise<MangaExtractionResult> {
  const url = supabaseUrl || process.env.MANGA_SUPABASE_URL;
  const key = apiKey || process.env.MANGA_SUPABASE_KEY;
  const now = new Date().toISOString();
  const qualityLogs: EtlQualityLog[] = [];

  if (!url || !key) {
    return {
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
      qualityLogs: [
        {
          id: "dq-manga-nokey",
          organizationSlug: "manga",
          severity: "warning",
          ruleName: "CONNECTOR_CREDENTIALS_CHECK",
          affectedTable: "org_connectors",
          recordsAffected: 0,
          message: "Manga & Light Novel Supabase URL or key missing.",
          createdAt: now,
        },
      ],
      error: "Missing Manga Supabase credentials",
    };
  }

  const [
    prodRes,
    varRes,
    catRes,
    supRes,
    seriesRes,
    chaptersRes,
    novelChaptersRes,
  ] = await Promise.all([
    fetchSupabaseRestAll<MangaProductRow>(
      url,
      key,
      "products?select=id,sku,title,slug,author,publisher,category_id,genre,format,price,digital_price,acquisition_cost,stock,status,created_at,updated_at&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaVariantRow>(
      url,
      key,
      "product_variants?select=id,product_id,variant_name,sku,price,stock&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaCategoryRow>(
      url,
      key,
      "categories?select=id,name&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaSupplierRow>(
      url,
      key,
      "suppliers?select=id,name,email,status&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaSeriesRow>(
      url,
      key,
      "manga_series?select=id,title,slug,genre,series_type,publication_status,created_at&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaChapterRow>(
      url,
      key,
      "chapters?select=id,series_id,chapter_number,title,access_type,price,status&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaChapterRow>(
      url,
      key,
      "novel_chapters?select=id,series_id,chapter_number,title,access_type,price,status&order=id.asc",
    ),
  ]);

  if (!prodRes.ok || !prodRes.data) {
    return {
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
      qualityLogs: [
        {
          id: "dq-manga-conn-err",
          organizationSlug: "manga",
          severity: "error",
          ruleName: "SOURCE_REACHABILITY",
          affectedTable: "products",
          recordsAffected: 0,
          message: `Failed to query live Manga & LN products (${prodRes.status}): ${prodRes.error ?? "Unknown error"}`,
          createdAt: now,
        },
      ],
      error: prodRes.error,
    };
  }

  const rawProducts = prodRes.data;
  const rawVariants = varRes.ok && varRes.data ? varRes.data : [];
  const rawCats = catRes.ok && catRes.data ? catRes.data : [];
  const rawSuppliers = supRes.ok && supRes.data ? supRes.data : [];
  const rawSeries = seriesRes.ok && seriesRes.data ? seriesRes.data : [];
  const rawChapters = chaptersRes.ok && chaptersRes.data ? chaptersRes.data : [];
  const rawNovelChapters =
    novelChaptersRes.ok && novelChaptersRes.data ? novelChaptersRes.data : [];

  const catById = new Map<number, string>(rawCats.map((c) => [c.id, c.name]));
  const prodMap = new Map<number, MangaProductRow>(
    rawProducts.map((p) => [p.id, p]),
  );

  let currencyConvertedCount = 0;
  const products: UnifiedProduct[] =
    rawProducts.length > 0
      ? rawProducts.map((p) => {
          const rawP = Number(p.price ?? 0);
          if (rawP >= 40) currencyConvertedCount += 1;
          const catName =
            (p.category_id ? catById.get(p.category_id) : undefined) ||
            p.genre ||
            p.format ||
            "Manga";

          return {
            id: `manga-${p.id}`,
            externalId: String(p.id),
            orgSlug: "manga",
            orgName: "Manga & Light Novel",
            sku: p.sku || `MNG-${String(p.id).padStart(4, "0")}`,
            name: p.title,
            seriesTitle: p.title.replace(/\s+Vol\.\s*\d+.*$/i, "").trim(),
            category: catName,
            formatOrSize: p.format || "Manga",
            priceUsd: toUsdBase(p.price),
            stockQty: Number(p.stock ?? 0),
            reservedQty: 0,
            reorderThreshold: 15,
            isActive: p.status === "active",
            source: "live_supabase",
            updatedAt: p.updated_at || p.created_at || now,
            raw: p as unknown as Record<string, unknown>,
          };
        })
      : [];

  const variants: UnifiedVariant[] =
    rawVariants.length > 0
      ? rawVariants.map((v) => {
          const parent = prodMap.get(v.product_id);
          return {
            id: `manga-var-${v.id}`,
            productId: `manga-${v.product_id}`,
            productName: parent?.title ?? `Manga Product #${v.product_id}`,
            orgSlug: "manga",
            sku: v.sku || `${parent?.sku ?? "MNG"}-${v.id}`,
            sizeOrFormat: v.variant_name,
            stock: Number(v.stock ?? 0),
            reservedStock: 0,
            reorderThreshold: 10,
            unitPriceUsd: toUsdBase(v.price),
            updatedAt: parent?.updated_at || now,
          };
        })
      : [];

  qualityLogs.push({
    id: "dq-manga-catalog-ok",
    organizationSlug: "manga",
    severity: "info",
    ruleName: "LIVE_CATALOG_EXTRACTION",
    affectedTable: "products, manga_series, chapters, novel_chapters",
    recordsAffected:
      rawProducts.length +
      rawSeries.length +
      rawChapters.length +
      rawNovelChapters.length,
    message: `Extracted ${rawProducts.length} live products, ${rawSeries.length} series, ${rawChapters.length} manga chapters, and ${rawNovelChapters.length} novel chapters from Manga & Light Novel Supabase.`,
    createdAt: now,
  });

  if (currencyConvertedCount > 0) {
    qualityLogs.push({
      id: "dq-manga-currency-norm",
      organizationSlug: "manga",
      severity: "info",
      ruleName: "CURRENCY_NORMALIZATION_TRANSFORM",
      affectedTable: "products",
      recordsAffected: currencyConvertedCount,
      message: `Normalized ${currencyConvertedCount} PHP-denominated Manga & Light Novel product prices into conformed USD base during ETL Transform.`,
      createdAt: now,
    });
  }

  // Probe orders, order_items, series_views, series_follows, reviews, profiles
  const [
    ordersRes,
    orderItemsRes,
    viewsRes,
    followsRes,
    reviewsRes,
    profilesRes,
    opExRes,
    refundsRes,
    invMovRes,
    authUsersRes,
  ] = await Promise.all([
    fetchSupabaseRestAll<MangaOrderRow>(
      url,
      key,
      "orders?select=id,order_number,user_id,total,payment_method,payment_status,order_status,recipient,created_at&order=id.desc",
    ),
    fetchSupabaseRestAll<MangaOrderItemRow>(
      url,
      key,
      "order_items?select=id,order_id,product_id,title_snapshot,quantity,unit_price,unit_cost,edition&order=order_id.desc",
    ),
    fetchSupabaseRestAll<MangaSeriesViewRow>(
      url,
      key,
      "series_views?select=id,series_id,view_date,views&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaSeriesFollowRow>(
      url,
      key,
      "series_follows?select=id,series_id&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaReviewRow>(
      url,
      key,
      "reviews?select=id,series_id,product_id,rating,created_at&order=id.asc",
    ),
    fetchSupabaseRestAll<MangaProfileRow>(
      url,
      key,
      "profiles?select=id,display_name,email,role,status,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MangaOpExRow>(
      url,
      key,
      "operating_expenses?select=id,category,amount,expense_date,reference&order=expense_date.desc",
    ),
    fetchSupabaseRestAll<MangaRefundRow>(
      url,
      key,
      "refunds?select=id,order_item_id,quantity,amount,reason,status,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MangaInvMovementRow>(
      url,
      key,
      "inventory_movements?select=id,product_id,movement_type,quantity_change,reference,note,created_at&order=created_at.desc",
    ),
    fetchSupabaseAuthUsersAll(url, key),
  ]);

  const authById = new Map<string, SupabaseAuthAdminUser>();
  if (authUsersRes.ok && authUsersRes.data) {
    for (const au of authUsersRes.data) authById.set(au.id, au);
  }

  const rawOrders = ordersRes.ok && ordersRes.data ? ordersRes.data : [];
  const rawProfiles = profilesRes.ok && profilesRes.data ? profilesRes.data : [];
  const ordersLiveAccessible = Boolean(ordersRes.ok && rawOrders.length > 0);
  const transactions: UnifiedTransaction[] = [];
  const customers: UnifiedCustomer[] = [];

  const profileMap = new Map(rawProfiles.map((p) => [p.id, p]));
  const ordersByUser = new Map<string, MangaOrderRow[]>();
  for (const ord of rawOrders) {
    const arr = ordersByUser.get(ord.user_id) ?? [];
    arr.push(ord);
    ordersByUser.set(ord.user_id, arr);
  }

  const mapPaymentStatus = (
    status: string,
  ): UnifiedTransaction["paymentStatus"] =>
    status === "paid"
      ? "paid"
      : status === "refunded"
        ? "refunded"
        : status === "failed"
          ? "failed"
          : "pending";

  const mapOrderStatus = (status: string): UnifiedTransaction["txStatus"] =>
    status === "delivered"
      ? "completed"
      : status === "shipped"
        ? "shipped"
        : status === "cancelled"
          ? "cancelled"
          : "processing";

  if (ordersLiveAccessible) {
    const orderMap = new Map(rawOrders.map((o) => [o.id, o]));
    const items =
      orderItemsRes.ok && orderItemsRes.data ? orderItemsRes.data : [];
    const ordersWithItems = new Set<number>();

    for (const item of items) {
      const ord = orderMap.get(item.order_id);
      if (!ord) continue;
      ordersWithItems.add(ord.id);
      const prod = prodMap.get(item.product_id);
      const prof = profileMap.get(ord.user_id);
      const auth = authById.get(ord.user_id);
      const unitUsd = toUsdBase(item.unit_price);
      const rawUnitCost = item.unit_cost ?? prod?.acquisition_cost;
      const unitCostUsd =
        rawUnitCost !== undefined && rawUnitCost !== null
          ? toUsdBase(rawUnitCost)
          : undefined;
      const qty = Number(item.quantity ?? 1);
      transactions.push({
        id: `manga-oi-${item.id}`,
        externalTxId: ord.order_number,
        orgSlug: "manga",
        orgName: "Manga & Light Novel",
        customerId: ord.user_id,
        customerName:
          ord.recipient ||
          prof?.display_name ||
          auth?.fullName ||
          `Reader ${ord.user_id.slice(0, 8)}`,
        customerEmail:
          prof?.email || auth?.email || `${ord.user_id.slice(0, 8)}@manga.loxada.com`,
        titleName:
          prod?.title.replace(/\s+Vol\.\s*\d+.*$/i, "").trim() ||
          item.title_snapshot ||
          "Manga Title",
        productName: `${item.title_snapshot || prod?.title || "Volume"} (${item.edition})`,
        quantity: qty,
        unitPriceUsd: unitUsd,
        unitCostUsd,
        editionOrSize: item.edition || "Print",
        totalAmountUsd: Number((unitUsd * qty).toFixed(2)),
        paymentMethod: ord.payment_method || "gcash",
        paymentStatus: mapPaymentStatus(ord.payment_status),
        txStatus: mapOrderStatus(ord.order_status),
        txDate: ord.created_at,
        source: "live_supabase",
      });
    }

    // Fallback for orders without matching order_items
    for (const ord of rawOrders) {
      if (ordersWithItems.has(ord.id)) continue;
      const prof = profileMap.get(ord.user_id);
      const auth = authById.get(ord.user_id);
      const totalUsd = toUsdBase(ord.total);
      transactions.push({
        id: `manga-ord-${ord.id}`,
        externalTxId: ord.order_number,
        orgSlug: "manga",
        orgName: "Manga & Light Novel",
        customerId: ord.user_id,
        customerName:
          ord.recipient ||
          prof?.display_name ||
          auth?.fullName ||
          `Reader ${ord.user_id.slice(0, 8)}`,
        customerEmail:
          prof?.email || auth?.email || `${ord.user_id.slice(0, 8)}@manga.loxada.com`,
        titleName: "Manga & Light Novel Order",
        productName: `Order ${ord.order_number}`,
        quantity: 1,
        unitPriceUsd: totalUsd,
        totalAmountUsd: totalUsd,
        paymentMethod: ord.payment_method || "gcash",
        paymentStatus: mapPaymentStatus(ord.payment_status),
        txStatus: mapOrderStatus(ord.order_status),
        txDate: ord.created_at,
        source: "live_supabase",
      });
    }

    qualityLogs.push({
      id: "dq-manga-orders-ok",
      organizationSlug: "manga",
      severity: "info",
      ruleName: "LIVE_ORDERS_EXTRACTION",
      affectedTable: "orders, order_items",
      recordsAffected: transactions.length,
      message: `Extracted ${transactions.length} live Manga & Light Novel order line items from ${rawOrders.length} orders.`,
      createdAt: now,
    });
  } else {
    qualityLogs.push({
      id: "dq-manga-orders-rls",
      organizationSlug: "manga",
      severity: "warning",
      ruleName: "RLS_PRIVILEGE_GUARD",
      affectedTable: "orders, order_items",
      recordsAffected: 0,
      message:
        "Manga orders returned 0 rows under current key (RLS-protected or empty). Add a secret/service_role key to extract live order rows.",
      createdAt: now,
    });
  }

  // Extract customers independently of order count
  if (rawProfiles.length > 0) {
    for (const prof of rawProfiles) {
      const uOrders = ordersByUser.get(prof.id) ?? [];
      if (prof.role !== "customer" && uOrders.length === 0) continue;
      const auth = authById.get(prof.id);
      const spentUsd = uOrders.reduce((s, o) => s + toUsdBase(o.total), 0);
      customers.push({
        id: prof.id,
        name: prof.display_name || auth?.fullName || "Manga Reader",
        email:
          prof.email || auth?.email || `${prof.id.slice(0, 8)}@manga.loxada.com`,
        primaryOrgSlug: "manga",
        accountType: prof.role || "customer",
        accountStatus: prof.status === "suspended" ? "suspended" : "active",
        totalOrders: uOrders.length,
        totalSpentUsd: Number(spentUsd.toFixed(2)),
        createdAt: prof.created_at || auth?.createdAt || undefined,
        lastSignInAt: auth?.lastSignInAt || undefined,
        lastActivityAt:
          uOrders[0]?.created_at ||
          auth?.lastSignInAt ||
          prof.created_at ||
          auth?.createdAt ||
          now,
        rfmSegment:
          spentUsd > 120
            ? "Champions"
            : spentUsd > 40
              ? "Loyal"
              : uOrders.length > 0
                ? "Potential"
                : "At-Risk",
      });
    }
    customers.sort((a, b) => b.totalSpentUsd - a.totalSpentUsd);
    qualityLogs.push({
      id: "dq-manga-profiles-ok",
      organizationSlug: "manga",
      severity: "info",
      ruleName: "LIVE_CUSTOMERS_EXTRACTION",
      affectedTable: "profiles",
      recordsAffected: customers.length,
      message: `Extracted ${customers.length} live Manga & Light Novel customer profiles.`,
      createdAt: now,
    });
  }

  // Engagement facts built directly from live manga_series + chapters + novel_chapters + series_views + series_follows + reviews
  const chapterCountBySeries = new Map<number, number>();
  for (const ch of [...rawChapters, ...rawNovelChapters]) {
    chapterCountBySeries.set(
      ch.series_id,
      (chapterCountBySeries.get(ch.series_id) ?? 0) + 1,
    );
  }
  const viewsBySeries = new Map<number, number>();
  if (viewsRes.ok && viewsRes.data) {
    for (const v of viewsRes.data) {
      viewsBySeries.set(
        v.series_id,
        (viewsBySeries.get(v.series_id) ?? 0) + Number(v.views ?? 0),
      );
    }
  }
  const followsBySeries = new Map<number, number>();
  if (followsRes.ok && followsRes.data) {
    for (const f of followsRes.data) {
      followsBySeries.set(
        f.series_id,
        (followsBySeries.get(f.series_id) ?? 0) + 1,
      );
    }
  }
  const ratingAggBySeries = new Map<number, { sum: number; cnt: number }>();
  if (reviewsRes.ok && reviewsRes.data) {
    for (const r of reviewsRes.data) {
      if (!r.series_id) continue;
      const prev = ratingAggBySeries.get(r.series_id) ?? { sum: 0, cnt: 0 };
      prev.sum += Number(r.rating ?? 0);
      prev.cnt += 1;
      ratingAggBySeries.set(r.series_id, prev);
    }
  }

  const engagementFacts: EngagementFactRecord[] =
    rawSeries.length > 0
      ? rawSeries
          .map((s) => {
            const rat = ratingAggBySeries.get(s.id);
            const avgRat =
              rat && rat.cnt > 0 ? Number((rat.sum / rat.cnt).toFixed(2)) : 0;
            return {
              id: `eng-manga-live-${s.id}`,
              orgSlug: "manga" as const,
              titleSlug: s.slug || `series-${s.id}`,
              titleName: s.title,
              viewsCount: viewsBySeries.get(s.id) ?? 0,
              followsOrFavorites: followsBySeries.get(s.id) ?? 0,
              episodeOrChapterCount: chapterCountBySeries.get(s.id) ?? 0,
              rating: avgRat,
              recordedAt: s.created_at || now,
              source: "live_supabase" as const,
            };
          })
          .sort(
            (a, b) =>
              b.followsOrFavorites +
              b.episodeOrChapterCount -
              (a.followsOrFavorites + a.episodeOrChapterCount),
          )
      : [];

  const rawOpEx = opExRes.ok && opExRes.data ? opExRes.data : [];
  const rawRefunds = refundsRes.ok && refundsRes.data ? refundsRes.data : [];
  const rawInvMovs = invMovRes.ok && invMovRes.data ? invMovRes.data : [];

  const operatingExpenses: OperatingExpenseRecord[] = rawOpEx.map((e) => ({
    id: `manga-exp-${e.id}`,
    orgSlug: "manga",
    category: e.category || "Operating Expense",
    amountUsd: toUsdBase(e.amount),
    expenseDate: e.expense_date,
    reference: e.reference ?? null,
  }));

  const refunds: ReturnRefundRecord[] = rawRefunds.map((r) => ({
    id: `manga-ref-${r.id}`,
    orgSlug: "manga",
    orderId: String(r.order_item_id),
    reason: r.reason || "Customer Refund",
    status: r.status || "completed",
    refundAmountUsd: toUsdBase(r.amount),
    restock: false,
    createdAt: r.created_at,
  }));

  const inventoryMovements: InventoryMovementRecord[] = rawInvMovs.map((m) => ({
    id: `manga-mov-${m.id}`,
    orgSlug: "manga",
    itemRef: String(m.product_id),
    itemName: prodMap.get(m.product_id)?.title || `Manga Product #${m.product_id}`,
    movementType: m.movement_type,
    quantityChange: Number(m.quantity_change ?? 0),
    reason: m.note || m.reference || m.movement_type,
    createdAt: m.created_at,
  }));

  return {
    connected: true,
    products,
    variants,
    transactions,
    customers,
    engagementFacts,
    suppliers: rawSuppliers.map((s) => ({
      externalId: String(s.id),
      name: s.name,
      email: s.email,
      status: s.status,
    })),
    operatingExpenses,
    refunds,
    inventoryMovements,
    seriesCount: rawSeries.length,
    chaptersCount: rawChapters.length + rawNovelChapters.length,
    ordersLiveAccessible,
    qualityLogs,
  };
}

export async function writeMangaProductThroughProxy(
  supabaseUrl: string,
  apiKey: string,
  mode: "create" | "update",
  payload: {
    externalId?: string;
    title: string;
    slug: string;
    sku?: string;
    genre?: string;
    format?: string;
    synopsis?: string;
    priceUsd: number;
    stock: number;
    isActive: boolean;
  },
): Promise<{ ok: boolean; status: number; error?: string; data?: unknown }> {
  const cleanBase = supabaseUrl.replace(/\/+$/, "");
  const normalizedFormat =
    payload.format === "Light Novel" || payload.format === "Merchandise"
      ? payload.format
      : "Manga";
  const pricePhp = Number((Math.max(0, payload.priceUsd) * 58).toFixed(2));
  const status = payload.isActive ? "active" : "archived";

  try {
    if (mode === "create") {
      const res = await fetch(`${cleanBase}/rest/v1/products`, {
        method: "POST",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          sku: payload.sku || null,
          title: payload.title,
          slug: payload.slug,
          genre: payload.genre || null,
          format: normalizedFormat,
          synopsis: payload.synopsis || null,
          price: pricePhp,
          stock: Math.max(0, Math.round(payload.stock)),
          status,
        }),
      });
      if (!res.ok) {
        return { ok: false, status: res.status, error: await res.text() };
      }
      return { ok: true, status: res.status, data: await res.json() };
    }

    const res = await fetch(
      `${cleanBase}/rest/v1/products?id=eq.${encodeURIComponent(payload.externalId || "")}`,
      {
        method: "PATCH",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          title: payload.title,
          slug: payload.slug,
          genre: payload.genre || null,
          format: normalizedFormat,
          price: pricePhp,
          stock: Math.max(0, Math.round(payload.stock)),
          status,
          ...(payload.sku ? { sku: payload.sku } : {}),
          ...(payload.synopsis !== undefined ? { synopsis: payload.synopsis } : {}),
        }),
      },
    );
    if (!res.ok) {
      return { ok: false, status: res.status, error: await res.text() };
    }
    return { ok: true, status: res.status, data: await res.json() };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function writeMangaStockThroughProxy(
  supabaseUrl: string,
  apiKey: string,
  productId: string,
  newStock: number,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const cleanBase = supabaseUrl.replace(/\/+$/, "");
  try {
    const res = await fetch(
      `${cleanBase}/rest/v1/products?id=eq.${encodeURIComponent(productId)}`,
      {
        method: "PATCH",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          stock: Math.max(0, Math.round(newStock)),
          updated_at: new Date().toISOString(),
        }),
      },
    );
    if (!res.ok) {
      return { ok: false, status: res.status, error: await res.text() };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
