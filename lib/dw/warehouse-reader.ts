import {
  EngagementFactRecord,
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
import { SupabaseClient } from "@supabase/supabase-js";

function toUsd(val: unknown, currencyHint = "PHP"): number {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (currencyHint.toUpperCase() === "USD") return Number(n.toFixed(2));
  if (currencyHint.toUpperCase() === "PHP" || n >= 40) {
    return Number((n / 58).toFixed(2));
  }
  return Number(n.toFixed(2));
}

async function readBronzeAll(
  supabase: SupabaseClient,
  schema: "src_manga" | "src_anime" | "src_merch",
  table: string,
): Promise<Record<string, unknown>[]> {
  const allRows: Record<string, unknown>[] = [];
  let offset = 0;
  const pageSize = 1000;
  try {
    while (offset < 100000) {
      const { data, error } = await supabase.rpc("read_bronze_table", {
        p_schema: schema,
        p_table: table,
        p_limit: pageSize,
        p_offset: offset,
      });
      if (error || !Array.isArray(data) || data.length === 0) break;
      allRows.push(...(data as Record<string, unknown>[]));
      if (data.length < pageSize) break;
      offset += data.length;
    }
    return allRows;
  } catch {
    return allRows;
  }
}

async function selectAllPaged(
  supabase: SupabaseClient,
  table: string,
  orderCol?: string,
) {
  const allRows: Record<string, unknown>[] = [];
  let offset = 0;
  const pageSize = 1000;
  while (offset < 100000) {
    let q = supabase.from(table).select("*").range(offset, offset + pageSize - 1);
    if (orderCol) q = q.order(orderCol, { ascending: true });
    const { data, error } = await q;
    if (error || !data || data.length === 0) break;
    allRows.push(...(data as Record<string, unknown>[]));
    if (data.length < pageSize) break;
    offset += data.length;
  }
  return { data: allRows };
}

export async function loadSnapshotFromWarehouse(
  supabase: SupabaseClient,
  organizations: OrganizationRecord[],
) {
  const orgNameMap = new Map(organizations.map((o) => [o.slug, o.name]));
  const activeOrgSlugs = new Set(
    organizations.filter((o) => o.status !== "inactive").map((o) => o.slug),
  );

  // Query core Silver/Gold DW tables with full pagination (bypassing 1,000-row PostgREST cap)
  const [stgProdRes, stgTxRes, dimUserRes, factSubsRes, factEngRes, dimOrgRes, dimTitleRes] =
    await Promise.all([
      selectAllPaged(supabase, "stg_products", "id"),
      selectAllPaged(supabase, "stg_transactions", "id"),
      selectAllPaged(supabase, "dim_user", "user_key"),
      selectAllPaged(supabase, "fact_subs", "subs_id"),
      selectAllPaged(supabase, "fact_engagement", "engagement_id"),
      supabase.from("dim_organization").select("org_key, org_slug"),
      supabase.from("dim_title").select("title_key, title_slug, title_name"),
    ]);

  // Query Bronze ops tables in parallel for full operational history
  const [
    merchVarsRaw,
    merchProdsRaw,
    merchOrdersRaw,
    merchItemsRaw,
    merchSupsRaw,
    merchPosRaw,
    merchPoLinesRaw,
    merchReceiptsRaw,
    merchShipsRaw,
    merchReturnsRaw,
    merchMovsRaw,
    merchHistRaw,
    mangaProdsRaw,
    mangaItemsRaw,
    mangaOpExRaw,
    mangaRefundsRaw,
    mangaMovsRaw,
    mangaVarsRaw,
    animeSubsRaw,
    animePayReqsRaw,
    mangaProfsRaw,
    merchProfsRaw,
  ] = await Promise.all([
    readBronzeAll(supabase, "src_merch", "product_variants"),
    readBronzeAll(supabase, "src_merch", "products"),
    readBronzeAll(supabase, "src_merch", "orders"),
    readBronzeAll(supabase, "src_merch", "order_items"),
    readBronzeAll(supabase, "src_merch", "supplier_registry"),
    readBronzeAll(supabase, "src_merch", "supplier_purchase_orders"),
    readBronzeAll(supabase, "src_merch", "supplier_purchase_order_lines"),
    readBronzeAll(supabase, "src_merch", "supplier_receipts"),
    readBronzeAll(supabase, "src_merch", "shipments"),
    readBronzeAll(supabase, "src_merch", "returns"),
    readBronzeAll(supabase, "src_merch", "inventory_movements"),
    readBronzeAll(supabase, "src_merch", "order_status_history"),
    readBronzeAll(supabase, "src_manga", "products"),
    readBronzeAll(supabase, "src_manga", "order_items"),
    readBronzeAll(supabase, "src_manga", "operating_expenses"),
    readBronzeAll(supabase, "src_manga", "refunds"),
    readBronzeAll(supabase, "src_manga", "inventory_movements"),
    readBronzeAll(supabase, "src_manga", "product_variants"),
    readBronzeAll(supabase, "src_anime", "subscriptions"),
    readBronzeAll(supabase, "src_anime", "payment_requests"),
    readBronzeAll(supabase, "src_manga", "profiles"),
    readBronzeAll(supabase, "src_merch", "profiles"),
  ]);

  const products: UnifiedProduct[] = (stgProdRes.data ?? [])
    .filter((r) => activeOrgSlugs.has(String(r.organization_slug)))
    .map((r) => ({
      id: `${r.organization_slug}-${r.external_product_id}`,
      externalId: String(r.external_product_id),
      orgSlug: String(r.organization_slug),
      orgName:
        orgNameMap.get(String(r.organization_slug)) ||
        String(r.organization_slug),
      sku: String(r.sku || r.external_product_id),
      name: String(r.name),
      seriesTitle: String(r.series_title || "Original IP"),
      category: String(r.category || "General"),
      formatOrSize: String(r.format_or_size || "Standard"),
      priceUsd: Number(r.unit_price ?? 0),
      stockQty: Number(r.stock_qty ?? 0),
      reservedQty: Number(r.reserved_qty ?? 0),
      reorderThreshold: String(r.organization_slug) === "anime" ? 0 : 12,
      isActive: Boolean(r.is_active),
      source: "live_supabase",
      updatedAt: String(r.extracted_at),
      raw: (r.raw_payload as Record<string, unknown>) || undefined,
    }));

  // Build cost maps from Bronze PO lines & Manga order_items
  const unitCostByMerchVar = new Map<string, number>();
  const poTotalCostUsd = new Map<string, number>();
  for (const l of merchPoLinesRaw) {
    const costUsd = toUsd(l.unit_cost_php, "PHP");
    const vid = String(l.product_variant_id || "");
    if (vid && costUsd > 0) unitCostByMerchVar.set(vid, costUsd);
    const poId = String(l.purchase_order_id || "");
    poTotalCostUsd.set(
      poId,
      (poTotalCostUsd.get(poId) ?? 0) +
        costUsd * Number(l.quantity_ordered ?? 0),
    );
  }
  const merchItemCostMap = new Map<string, number>();
  for (const mi of merchItemsRaw) {
    const vid = String(mi.product_variant_id || "");
    const c = unitCostByMerchVar.get(vid);
    if (c) merchItemCostMap.set(String(mi.id), c);
  }

  const mangaProdCostMap = new Map<string, number>();
  const mangaProdNameMap = new Map<string, string>();
  for (const mp of mangaProdsRaw) {
    mangaProdCostMap.set(String(mp.id), toUsd(mp.acquisition_cost, "PHP"));
    mangaProdNameMap.set(String(mp.id), String(mp.title || ""));
  }
  const mangaItemCostMap = new Map<string, number>();
  for (const oi of mangaItemsRaw) {
    const c =
      oi.unit_cost !== undefined && oi.unit_cost !== null
        ? toUsd(oi.unit_cost, "PHP")
        : mangaProdCostMap.get(String(oi.product_id));
    if (c !== undefined) mangaItemCostMap.set(`manga-oi-${oi.id}`, c);
  }

  const baseTransactions: UnifiedTransaction[] = (stgTxRes.data ?? []).map((t) => {
    const slug = String(t.organization_slug);
    const prodExtId = String(t.product_external_id);
    const rawExtTx = String(t.external_tx_id || "");
    const cleanExtTx = rawExtTx.includes("::")
      ? rawExtTx.split("::")[0]
      : rawExtTx;
    const unitCostUsd =
      slug === "merchandise"
        ? merchItemCostMap.get(prodExtId)
        : slug === "manga"
          ? mangaItemCostMap.get(prodExtId)
          : undefined;
    return {
      id: prodExtId,
      externalTxId: cleanExtTx,
      orgSlug: slug,
      orgName: orgNameMap.get(slug) || slug,
      customerId: String(t.customer_external_id || "cust"),
      customerName: String(t.customer_name || "Customer"),
      customerEmail: String(t.customer_email || ""),
      titleName: String(t.title_name || "Original IP"),
      productName: String(t.product_name || ""),
      quantity: Number(t.quantity ?? 1),
      unitPriceUsd: Number(t.unit_price ?? 0),
      unitCostUsd,
      totalAmountUsd: Number(t.total_amount ?? 0),
      paymentMethod: String(t.payment_method || "card"),
      paymentStatus: (t.payment_status as UnifiedTransaction["paymentStatus"]) || "pending",
      txStatus: (t.tx_status as UnifiedTransaction["txStatus"]) || "processing",
      txDate: String(t.tx_date),
      source: "live_supabase",
    };
  });

  // Ensure Anime payment_requests are present in DW Archive even if stg_transactions missed Anime rows
  const hasAnimeStgTx = baseTransactions.some((t) => t.orgSlug === "anime");
  const animeFallbackTxs: UnifiedTransaction[] =
    !hasAnimeStgTx && animePayReqsRaw.length > 0
      ? animePayReqsRaw.map((pr) => {
          const normStatus = String(pr.status || "").toLowerCase();
          const paymentStatus: UnifiedTransaction["paymentStatus"] =
            normStatus === "approved" || normStatus === "paid"
              ? "paid"
              : normStatus === "rejected" || normStatus === "failed"
                ? "failed"
                : "pending";
          const txStatus: UnifiedTransaction["txStatus"] =
            normStatus === "approved" || normStatus === "paid"
              ? "completed"
              : normStatus === "rejected" || normStatus === "cancelled"
                ? "cancelled"
                : "processing";
          const amtUsd = toUsd(pr.amount, "PHP");
          const uid = String(pr.user_id || "anime-user");
          const prIdStr = String(pr.id);
          return {
            id: `anime-pr-${prIdStr}`,
            externalTxId: String(
              pr.reference_number || `ANM-PR-${prIdStr.slice(0, 8)}`,
            ),
            orgSlug: "anime",
            orgName: orgNameMap.get("anime") || "Anime",
            customerId: uid,
            customerName: `Anime User ${uid.slice(0, 8)}`,
            customerEmail: `${uid.slice(0, 8)}@anime.loxada.com`,
            titleName: String(pr.plan || "Anime Subscription"),
            productName: `Anime Plan: ${String(pr.plan || "Premium")}`,
            quantity: 1,
            unitPriceUsd: amtUsd,
            totalAmountUsd: amtUsd,
            paymentMethod: String(pr.payment_method || "gcash"),
            paymentStatus,
            txStatus,
            txDate: String(pr.created_at || new Date().toISOString()),
            source: "live_supabase",
          };
        })
      : [];

  const transactions: UnifiedTransaction[] = [
    ...baseTransactions,
    ...animeFallbackTxs,
  ];

  // Map variants from Bronze src_merch & src_manga
  const merchProdById = new Map(merchProdsRaw.map((p) => [String(p.id), p]));
  const variants: UnifiedVariant[] = [
    ...merchVarsRaw.map((v) => {
      const parent = merchProdById.get(String(v.product_id));
      const baseSku =
        (parent?.sku as string) ||
        `ACM-${String(v.product_id).padStart(4, "0")}`;
      return {
        id: `merch-var-${v.id}`,
        productId: `merch-${v.product_id}`,
        productName: String(parent?.name || `Merch #${v.product_id}`),
        orgSlug: "merchandise",
        sku: `${baseSku}-${v.size}`,
        sizeOrFormat: String(v.size || "Standard"),
        stock: Number(v.stock ?? 0),
        reservedStock: Number(v.reserved_stock ?? 0),
        reorderThreshold: 10,
        unitPriceUsd: toUsd(parent?.price, "PHP"),
        updatedAt: String(v.updated_at || v.created_at || new Date().toISOString()),
      };
    }),
    ...mangaVarsRaw.map((v) => {
      const pid = String(v.product_id);
      return {
        id: `manga-var-${v.id}`,
        productId: `manga-${pid}`,
        productName: mangaProdNameMap.get(pid) || `Manga Product #${pid}`,
        orgSlug: "manga",
        sku: String(v.sku || `MNG-${pid}-${v.id}`),
        sizeOrFormat: String(v.variant_name || "Standard"),
        stock: Number(v.stock ?? 0),
        reservedStock: 0,
        reorderThreshold: 10,
        unitPriceUsd: toUsd(v.price, "PHP"),
        updatedAt: new Date().toISOString(),
      };
    }),
  ];

  // Map customers + compute order totals from transactions
  const custOrders = new Map<string, { orders: Set<string>; spent: number; lastAt: string }>();
  for (const tx of transactions) {
    if (tx.txStatus === "cancelled" || tx.paymentStatus === "failed") continue;
    const prev = custOrders.get(tx.customerId) ?? {
      orders: new Set<string>(),
      spent: 0,
      lastAt: tx.txDate,
    };
    prev.orders.add(tx.externalTxId);
    prev.spent += tx.totalAmountUsd;
    if (tx.txDate > prev.lastAt) prev.lastAt = tx.txDate;
    custOrders.set(tx.customerId, prev);
  }
  const createdAtByExtId = new Map<string, string>();
  for (const p of [...mangaProfsRaw, ...merchProfsRaw]) {
    if (p.id && p.created_at) {
      createdAtByExtId.set(String(p.id), String(p.created_at));
    }
  }
  for (const s of animeSubsRaw) {
    if (s.user_id && s.created_at && !createdAtByExtId.has(String(s.user_id))) {
      createdAtByExtId.set(String(s.user_id), String(s.created_at));
    }
  }

  const customers: UnifiedCustomer[] = (dimUserRes.data ?? [])
    .filter((u) => !String(u.email || "").toLowerCase().endsWith("@loxada.io"))
    .map((u) => {
      const extId = String(u.external_user_id);
      const stats = custOrders.get(extId);
      const createdAt = createdAtByExtId.get(extId);
      return {
        id: extId,
        name: String(u.user_name),
        email: String(u.email || ""),
        primaryOrgSlug: String(u.primary_org_slug || "merchandise"),
        accountType: String(u.account_type || "customer"),
        accountStatus: (u.account_status as "active" | "suspended") || "active",
        totalOrders: stats?.orders.size ?? 0,
        totalSpentUsd: Number((stats?.spent ?? 0).toFixed(2)),
        createdAt,
        lastActivityAt: stats?.lastAt ?? createdAt ?? new Date().toISOString(),
        rfmSegment: (u.rfm_segment as UnifiedCustomer["rfmSegment"]) || "Potential",
      };
    });

  const orgSlugByKey = new Map(
    (dimOrgRes.data ?? []).map((o) => [o.org_key, String(o.org_slug)]),
  );
  const titleByKey = new Map(
    (dimTitleRes.data ?? []).map((t) => [t.title_key, t]),
  );

  // Derive clean row-level subscriptions from Bronze src_anime.subscriptions (preserving created_at, expires_at, status, user_id)
  const subscriptionFacts: SubscriptionFactRecord[] = (() => {
    if (animeSubsRaw.length > 0) {
      const planPhp = (p: string) =>
        p.toLowerCase() === "free" ? 0 : p.toLowerCase() === "premium" ? 199 : 99;
      const nowMs = Date.now();
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      return animeSubsRaw.map((s, idx) => {
        const plan = String(s.plan || "free");
        const subStatus = String(s.status || "active").toLowerCase();
        const isActive = subStatus === "active";
        const expStr = s.expires_at ? String(s.expires_at) : null;
        const expMs = expStr ? new Date(expStr).getTime() : NaN;
        const isExpiringSoon =
          isActive &&
          Number.isFinite(expMs) &&
          expMs > nowMs &&
          expMs - nowMs <= sevenDaysMs;
        return {
          id: `anime-sub-live-${String(s.id || idx + 1)}`,
          orgSlug: "anime",
          userId: String(s.user_id || "anime-user"),
          subscriptionType: plan,
          subscriptionCount: 1,
          activeCount: isActive ? 1 : 0,
          expiringSoonCount: isExpiringSoon ? 1 : 0,
          status: subStatus,
          mrrUsd: isActive ? Number((planPhp(plan) / 58).toFixed(2)) : 0,
          startedAt: String(s.created_at || new Date().toISOString()),
          expiresAt: expStr,
          source: "live_supabase",
        };
      });
    }
    return (factSubsRes.data ?? [])
      .filter((s) => String(s.source_sub_key).startsWith("anime-sub-live-"))
      .map((s) => ({
        id: String(s.source_sub_key),
        orgSlug: "anime",
        userId: String(s.user_key),
        subscriptionType: String(s.subscription_type),
        subscriptionCount: Number(s.subscription_count ?? 1),
        activeCount: Number(s.active_count ?? 1),
        status: String(s.subscription_status || "active"),
        mrrUsd: Number(s.mrr_amount ?? 0),
        startedAt: String(s.loaded_at),
        source: "live_supabase",
      }));
  })();

  const engagementFacts: EngagementFactRecord[] = (factEngRes.data ?? [])
    .filter((e) => {
      const k = String(e.source_engagement_key || "");
      return k.startsWith("eng-manga-live-") || k.startsWith("eng-anime-live-");
    })
    .map((e) => {
    const slug = orgSlugByKey.get(e.org_key) === "anime" ? "anime" : "manga";
    const tInfo = titleByKey.get(e.title_key);
    return {
      id: String(e.source_engagement_key),
      orgSlug: slug,
      titleSlug: String(tInfo?.title_slug || "title"),
      titleName: String(tInfo?.title_name || "Title"),
      viewsCount: Number(e.views_count ?? 0),
      followsOrFavorites: Number(e.follows_or_favorites ?? 0),
      episodeOrChapterCount: Number(e.episode_or_chapter_count ?? 0),
      rating: Number(e.rating ?? 0),
      recordedAt: String(e.loaded_at),
      source: "live_supabase",
    };
  });

  // Operational Bronze tables
  const operatingExpenses: OperatingExpenseRecord[] = mangaOpExRaw.map((e) => ({
    id: `manga-exp-${e.id}`,
    orgSlug: "manga",
    category: String(e.category || "Operating Expense"),
    amountUsd: toUsd(e.amount, "PHP"),
    expenseDate: String(e.expense_date || ""),
    reference: e.reference ? String(e.reference) : null,
  }));

  const merchOrderNumById = new Map(
    merchOrdersRaw.map((o) => [String(o.id), String(o.order_number)]),
  );
  const merchOrderCreatedById = new Map(
    merchOrdersRaw.map((o) => [String(o.id), String(o.created_at)]),
  );
  const returnsRefunds: ReturnRefundRecord[] = [
    ...merchReturnsRaw.map((r) => ({
      id: String(r.id),
      orgSlug: "merchandise",
      orderId: merchOrderNumById.get(String(r.order_id)) || String(r.order_id),
      reason: String(r.reason || "Customer Return"),
      status: String(r.status || "completed"),
      refundAmountUsd: toUsd(r.refund_amount, "PHP"),
      restock: Boolean(r.restock),
      createdAt: String(r.created_at),
    })),
    ...mangaRefundsRaw.map((r) => ({
      id: `manga-ref-${r.id}`,
      orgSlug: "manga",
      orderId: String(r.order_item_id),
      reason: String(r.reason || "Customer Refund"),
      status: String(r.status || "completed"),
      refundAmountUsd: toUsd(r.amount, "PHP"),
      restock: false,
      createdAt: String(r.created_at),
    })),
  ];

  const shipments: ShipmentRecord[] = merchShipsRaw.map((sh) => {
    const ordCreated =
      merchOrderCreatedById.get(String(sh.order_id)) || String(sh.created_at);
    const shippedMs = sh.shipped_at ? new Date(String(sh.shipped_at)).getTime() : NaN;
    const delivMs = sh.delivered_at ? new Date(String(sh.delivered_at)).getTime() : NaN;
    const ordMs = ordCreated ? new Date(ordCreated).getTime() : NaN;
    const waitDaysTotal =
      Number.isFinite(ordMs) && Number.isFinite(delivMs) && delivMs >= ordMs
        ? Number(((delivMs - ordMs) / 86400000).toFixed(1))
        : null;
    const transitDays =
      Number.isFinite(shippedMs) && Number.isFinite(delivMs) && delivMs >= shippedMs
        ? Number(((delivMs - shippedMs) / 86400000).toFixed(1))
        : null;
    return {
      id: String(sh.id),
      orgSlug: "merchandise",
      orderId: String(sh.order_id),
      orderNumber:
        merchOrderNumById.get(String(sh.order_id)) || String(sh.order_id),
      carrier: String(sh.carrier || "Standard Courier"),
      trackingNumber: sh.tracking_number ? String(sh.tracking_number) : null,
      status: String(sh.status),
      shippedAt: sh.shipped_at ? String(sh.shipped_at) : null,
      deliveredAt: sh.delivered_at ? String(sh.delivered_at) : null,
      createdAt: ordCreated,
      waitDaysTotal,
      transitDays,
    };
  });

  const supNameMap = new Map(
    merchSupsRaw.map((s) => [String(s.id), String(s.legal_name)]),
  );
  const receiptByPo = new Map(
    merchReceiptsRaw.map((r) => [String(r.purchase_order_id), r]),
  );
  const supplierPos: SupplierPoRecord[] = merchPosRaw.map((po) => {
    const rec = receiptByPo.get(String(po.id));
    const orderedMs = new Date(String(po.ordered_at)).getTime();
    const recMs = rec ? new Date(String(rec.received_at)).getTime() : NaN;
    const leadDays =
      Number.isFinite(orderedMs) && Number.isFinite(recMs) && recMs >= orderedMs
        ? Number(((recMs - orderedMs) / 86400000).toFixed(1))
        : null;
    const isLate = Boolean(
      rec &&
        po.expected_on &&
        new Date(String(rec.received_at)).getTime() >
          new Date(`${po.expected_on}T23:59:59Z`).getTime(),
    );
    return {
      id: String(po.id),
      orgSlug: "merchandise",
      poNumber: String(po.purchase_order_number),
      supplierName: supNameMap.get(String(po.supplier_id)) || "Supplier",
      status: String(po.status),
      orderedAt: String(po.ordered_at),
      expectedOn: po.expected_on ? String(po.expected_on) : null,
      receivedAt: rec ? String(rec.received_at) : null,
      leadDays,
      isLate,
      totalCostUsd: Number((poTotalCostUsd.get(String(po.id)) ?? 0).toFixed(2)),
    };
  });

  const varByRawId = new Map(
    variants
      .filter((v) => v.orgSlug === "merchandise")
      .map((v) => [v.id.replace(/^merch-var-/, ""), v]),
  );
  const inventoryMovements: InventoryMovementRecord[] = [
    ...merchMovsRaw.map((m) => {
      const mv = varByRawId.get(String(m.product_variant_id));
      return {
        id: String(m.id),
        orgSlug: "merchandise",
        itemRef: String(m.product_variant_id),
        itemName: mv
          ? `${mv.productName} (${mv.sizeOrFormat})`
          : `Variant ${String(m.product_variant_id).slice(0, 8)}`,
        movementType: String(m.movement_type),
        quantityChange: Number(m.quantity_change ?? 0),
        reason: String(m.reason || m.reference_type),
        createdAt: String(m.created_at),
      };
    }),
    ...mangaMovsRaw.map((m) => ({
      id: `manga-mov-${m.id}`,
      orgSlug: "manga",
      itemRef: String(m.product_id),
      itemName:
        mangaProdNameMap.get(String(m.product_id)) ||
        `Manga Product #${m.product_id}`,
      movementType: String(m.movement_type),
      quantityChange: Number(m.quantity_change ?? 0),
      reason: String(m.note || m.reference || m.movement_type),
      createdAt: String(m.created_at),
    })),
  ];

  const orderStatusEvents: OrderStatusEventRecord[] = merchHistRaw.map((h) => ({
    id: String(h.id),
    orgSlug: "merchandise",
    orderId: String(h.order_id),
    orderNumber: merchOrderNumById.get(String(h.order_id)) || String(h.order_id),
    fromStatus: h.from_status ? String(h.from_status) : null,
    toStatus: String(h.to_status),
    fromPaymentStatus: h.from_payment_status ? String(h.from_payment_status) : null,
    toPaymentStatus: h.to_payment_status ? String(h.to_payment_status) : null,
    reason: h.reason ? String(h.reason) : null,
    createdAt: String(h.created_at),
  }));

  return {
    products,
    variants,
    transactions,
    customers,
    engagementFacts,
    subscriptionFacts,
    ops: {
      operatingExpenses,
      returnsRefunds,
      shipments,
      supplierPos,
      inventoryMovements,
      orderStatusEvents,
    },
    merchSuppliersCount: merchSupsRaw.length,
  };
}
