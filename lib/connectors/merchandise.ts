import {
  fetchSupabaseAuthUsersAll,
  fetchSupabaseRestAll,
  SupabaseAuthAdminUser,
} from "@/lib/connectors/rest";
import {
  EtlQualityLog,
  InventoryMovementRecord,
  OrderStatusEventRecord,
  ReturnRefundRecord,
  ShipmentRecord,
  SupplierPoRecord,
  UnifiedCustomer,
  UnifiedProduct,
  UnifiedTransaction,
  UnifiedVariant,
} from "@/lib/types";

interface MerchProductRow {
  id: number;
  slug: string;
  name: string;
  series: string;
  series_slug: string;
  price: number | string;
  category: string;
  images?: string[] | null;
  tag?: string | null;
  sizes?: string[] | null;
  description?: string | null;
  materials?: string | null;
  department?: string | null;
  is_active: boolean;
  sku?: string | null;
  created_at: string;
  updated_at: string;
}

interface MerchVariantRow {
  id: string;
  product_id: number;
  size: string;
  stock: number;
  reserved_stock: number;
  created_at: string;
  updated_at: string;
}

interface MerchOrderRow {
  id: string;
  order_number: string;
  user_id: string | null;
  email: string;
  status: string;
  payment_status: string;
  payment_method: string;
  currency: string;
  total: number | string;
  created_at: string;
}

interface MerchOrderItemRow {
  id: string;
  order_id: string;
  product_id: number | null;
  product_variant_id?: string | null;
  product_name: string;
  unit_price: number | string;
  quantity: number;
  selected_size: string;
  created_at: string;
}

interface MerchProfileRow {
  id: string;
  full_name: string;
  role: string;
  created_at: string;
}

interface MerchSupplierRow {
  id: string;
  legal_name: string;
  contact_email?: string | null;
  verification_status?: string | null;
}

interface MerchPoRow {
  id: string;
  purchase_order_number: string;
  supplier_id: string;
  status: string;
  ordered_at: string;
  expected_on?: string | null;
}

interface MerchPoLineRow {
  id: string;
  purchase_order_id: string;
  product_variant_id: string;
  quantity_ordered: number;
  unit_cost_php: number | string;
}

interface MerchReceiptRow {
  id: string;
  purchase_order_id: string;
  received_at: string;
}

interface MerchShipmentRow {
  id: string;
  order_id: string;
  carrier?: string | null;
  tracking_number?: string | null;
  status: string;
  shipped_at?: string | null;
  delivered_at?: string | null;
  created_at: string;
}

interface MerchReturnRow {
  id: string;
  order_id: string;
  reason: string;
  status: string;
  refund_amount?: number | string | null;
  restock: boolean;
  created_at: string;
}

interface MerchInvMovementRow {
  id: string;
  product_variant_id: string;
  movement_type: string;
  quantity_change: number;
  reference_type: string;
  reason?: string | null;
  created_at: string;
}

interface MerchOrderHistoryRow {
  id: string;
  order_id: string;
  from_status?: string | null;
  to_status: string;
  from_payment_status?: string | null;
  to_payment_status?: string | null;
  reason?: string | null;
  created_at: string;
}

export interface MerchExtractionResult {
  connected: boolean;
  products: UnifiedProduct[];
  variants: UnifiedVariant[];
  transactions: UnifiedTransaction[];
  customers: UnifiedCustomer[];
  suppliers: {
    externalId: string;
    name: string;
    email?: string | null;
    status: string;
  }[];
  shipments: ShipmentRecord[];
  returns: ReturnRefundRecord[];
  supplierPos: SupplierPoRecord[];
  inventoryMovements: InventoryMovementRecord[];
  orderStatusEvents: OrderStatusEventRecord[];
  ordersLiveAccessible: boolean;
  qualityLogs: EtlQualityLog[];
  error?: string;
}

function toUsdBase(
  rawAmount: number | string | null | undefined,
  currency?: string | null,
): number {
  const num = Number(rawAmount ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (currency?.toUpperCase() === "USD") return Number(num.toFixed(2));
  if (currency?.toUpperCase() === "PHP" || num >= 40) {
    return Number((num / 58).toFixed(2));
  }
  return Number(num.toFixed(2));
}

export async function extractMerchandiseLive(
  supabaseUrl?: string | null,
  apiKey?: string | null,
): Promise<MerchExtractionResult> {
  const url = supabaseUrl || process.env.MERCH_SUPABASE_URL;
  const key = apiKey || process.env.MERCH_SUPABASE_KEY;
  const now = new Date().toISOString();
  const qualityLogs: EtlQualityLog[] = [];

  if (!url || !key) {
    return {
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
      qualityLogs: [
        {
          id: `dq-merch-nokey`,
          organizationSlug: "merchandise",
          severity: "warning",
          ruleName: "CONNECTOR_CREDENTIALS_CHECK",
          affectedTable: "org_connectors",
          recordsAffected: 0,
          message: "Merchandise Supabase URL or key missing.",
          createdAt: now,
        },
      ],
      error: "Missing Merchandise Supabase credentials",
    };
  }

  const [prodRes, varRes] = await Promise.all([
    fetchSupabaseRestAll<MerchProductRow>(
      url,
      key,
      "products?select=id,slug,name,series,series_slug,price,category,images,tag,sizes,description,materials,department,is_active,sku,created_at,updated_at&order=id.asc",
    ),
    fetchSupabaseRestAll<MerchVariantRow>(
      url,
      key,
      "product_variants?select=id,product_id,size,stock,reserved_stock,created_at,updated_at&order=id.asc",
    ),
  ]);

  if (!prodRes.ok || !prodRes.data) {
    return {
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
      qualityLogs: [
        {
          id: `dq-merch-conn-err`,
          organizationSlug: "merchandise",
          severity: "error",
          ruleName: "SOURCE_REACHABILITY",
          affectedTable: "products",
          recordsAffected: 0,
          message: `Failed to query live Merchandise products (${prodRes.status}): ${prodRes.error ?? "Unknown error"}`,
          createdAt: now,
        },
      ],
      error: prodRes.error,
    };
  }

  const rawProducts = prodRes.data;
  const rawVariants = varRes.ok && varRes.data ? varRes.data : [];

  // Build lookup of stock per product_id
  const variantByProduct = new Map<number, MerchVariantRow[]>();
  for (const v of rawVariants) {
    const arr = variantByProduct.get(v.product_id) ?? [];
    arr.push(v);
    variantByProduct.set(v.product_id, arr);
  }

  let nullSkuCount = 0;
  const products: UnifiedProduct[] = rawProducts.map((p) => {
    const pVariants = variantByProduct.get(p.id) ?? [];
    const totalStock = pVariants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
    const totalReserved = pVariants.reduce(
      (sum, v) => sum + (v.reserved_stock ?? 0),
      0,
    );
    if (!p.sku) nullSkuCount += 1;
    const priceUsd = toUsdBase(p.price, "PHP");

    return {
      id: `merch-${p.id}`,
      externalId: String(p.id),
      orgSlug: "merchandise",
      orgName: "Merchandise (LOXADA ACM)",
      sku: p.sku || `ACM-${String(p.id).padStart(4, "0")}`,
      name: p.name,
      seriesTitle: p.series || "Original IP",
      category: p.category || "Apparel",
      formatOrSize:
        p.sizes && p.sizes.length > 0 ? p.sizes.join(", ") : "Standard",
      priceUsd,
      stockQty: totalStock,
      reservedQty: totalReserved,
      reorderThreshold: 12,
      isActive: Boolean(p.is_active),
      source: "live_supabase",
      updatedAt: p.updated_at || p.created_at || now,
      raw: p as unknown as Record<string, unknown>,
    };
  });

  const productMap = new Map<number, MerchProductRow>();
  for (const p of rawProducts) {
    productMap.set(p.id, p);
  }

  const variants: UnifiedVariant[] = rawVariants.map((v) => {
    const parent = productMap.get(v.product_id);
    return {
      id: v.id,
      productId: `merch-${v.product_id}`,
      productName: parent?.name ?? `Product #${v.product_id}`,
      orgSlug: "merchandise",
      sku: parent?.sku
        ? `${parent.sku}-${v.size}`
        : `ACM-${String(v.product_id).padStart(4, "0")}-${v.size}`,
      sizeOrFormat: v.size,
      stock: Number(v.stock ?? 0),
      reservedStock: Number(v.reserved_stock ?? 0),
      reorderThreshold: 6,
      unitPriceUsd: toUsdBase(parent?.price, "PHP"),
      updatedAt: v.updated_at || now,
    };
  });

  qualityLogs.push({
    id: `dq-merch-products-ok`,
    organizationSlug: "merchandise",
    severity: "info",
    ruleName: "LIVE_CATALOG_EXTRACTION",
    affectedTable: "products, product_variants",
    recordsAffected: products.length + variants.length,
    message: `Extracted ${products.length} live products and ${variants.length} size variants from Merchandise Supabase.`,
    createdAt: now,
  });

  if (nullSkuCount > 0) {
    qualityLogs.push({
      id: `dq-merch-sku-impute`,
      organizationSlug: "merchandise",
      severity: "info",
      ruleName: "SKU_NORMALIZATION_CLEANSING",
      affectedTable: "products",
      recordsAffected: nullSkuCount,
      message: `Imputed canonical ACM-#### SKUs during ETL Transform for ${nullSkuCount} products with null source SKU.`,
      createdAt: now,
    });
  }

  // Attempt live orders/order_items/profiles/supplier_registry + operational tables (requires service_role or admin JWT)
  const [
    ordersRes,
    orderItemsRes,
    profilesRes,
    suppliersRes,
    poRes,
    poLinesRes,
    receiptsRes,
    shipmentsRes,
    returnsRes,
    invMovRes,
    statusHistRes,
    authUsersRes,
  ] = await Promise.all([
    fetchSupabaseRestAll<MerchOrderRow>(
      url,
      key,
      "orders?select=id,order_number,user_id,email,status,payment_status,payment_method,currency,total,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchOrderItemRow>(
      url,
      key,
      "order_items?select=id,order_id,product_id,product_variant_id,product_name,unit_price,quantity,selected_size,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchProfileRow>(
      url,
      key,
      "profiles?select=id,full_name,role,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchSupplierRow>(
      url,
      key,
      "supplier_registry?select=id,legal_name,contact_email,verification_status&order=id.asc",
    ),
    fetchSupabaseRestAll<MerchPoRow>(
      url,
      key,
      "supplier_purchase_orders?select=id,purchase_order_number,supplier_id,status,ordered_at,expected_on&order=ordered_at.desc",
    ),
    fetchSupabaseRestAll<MerchPoLineRow>(
      url,
      key,
      "supplier_purchase_order_lines?select=id,purchase_order_id,product_variant_id,quantity_ordered,unit_cost_php",
    ),
    fetchSupabaseRestAll<MerchReceiptRow>(
      url,
      key,
      "supplier_receipts?select=id,purchase_order_id,received_at",
    ),
    fetchSupabaseRestAll<MerchShipmentRow>(
      url,
      key,
      "shipments?select=id,order_id,carrier,tracking_number,status,shipped_at,delivered_at,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchReturnRow>(
      url,
      key,
      "returns?select=id,order_id,reason,status,refund_amount,restock,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchInvMovementRow>(
      url,
      key,
      "inventory_movements?select=id,product_variant_id,movement_type,quantity_change,reference_type,reason,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchOrderHistoryRow>(
      url,
      key,
      "order_status_history?select=id,order_id,from_status,to_status,from_payment_status,to_payment_status,reason,created_at&order=created_at.desc",
    ),
    fetchSupabaseAuthUsersAll(url, key),
  ]);

  const authById = new Map<string, SupabaseAuthAdminUser>();
  if (authUsersRes.ok && authUsersRes.data) {
    for (const au of authUsersRes.data) authById.set(au.id, au);
  }

  const rawSuppliers =
    suppliersRes.ok && suppliersRes.data ? suppliersRes.data : [];
  const rawPos = poRes.ok && poRes.data ? poRes.data : [];
  const rawPoLines = poLinesRes.ok && poLinesRes.data ? poLinesRes.data : [];
  const rawReceipts = receiptsRes.ok && receiptsRes.data ? receiptsRes.data : [];
  const rawShipments = shipmentsRes.ok && shipmentsRes.data ? shipmentsRes.data : [];
  const rawReturns = returnsRes.ok && returnsRes.data ? returnsRes.data : [];
  const rawInvMovs = invMovRes.ok && invMovRes.data ? invMovRes.data : [];
  const rawStatusHist =
    statusHistRes.ok && statusHistRes.data ? statusHistRes.data : [];

  const unitCostUsdByVariant = new Map<string, number>();
  const poTotalCostUsd = new Map<string, number>();
  for (const l of rawPoLines) {
    const costUsd = toUsdBase(l.unit_cost_php, "PHP");
    if (l.product_variant_id && costUsd > 0) {
      unitCostUsdByVariant.set(l.product_variant_id, costUsd);
    }
    poTotalCostUsd.set(
      l.purchase_order_id,
      (poTotalCostUsd.get(l.purchase_order_id) ?? 0) +
        costUsd * Number(l.quantity_ordered ?? 0),
    );
  }

  const rawOrders = ordersRes.ok && ordersRes.data ? ordersRes.data : [];
  const rawProfiles = profilesRes.ok && profilesRes.data ? profilesRes.data : [];
  const ordersLiveAccessible = Boolean(ordersRes.ok && rawOrders.length > 0);
  const transactions: UnifiedTransaction[] = [];
  const customers: UnifiedCustomer[] = [];

  const ordersByUser = new Map<string, MerchOrderRow[]>();
  const ordersByEmail = new Map<string, MerchOrderRow[]>();
  for (const o of rawOrders) {
    if (o.user_id) {
      const arr = ordersByUser.get(o.user_id) ?? [];
      arr.push(o);
      ordersByUser.set(o.user_id, arr);
    }
    if (o.email) {
      const em = o.email.toLowerCase();
      const arr = ordersByEmail.get(em) ?? [];
      arr.push(o);
      ordersByEmail.set(em, arr);
    }
  }

  if (ordersLiveAccessible) {
    const orderMap = new Map<string, MerchOrderRow>();
    for (const o of rawOrders) orderMap.set(o.id, o);

    const items = orderItemsRes.ok && orderItemsRes.data ? orderItemsRes.data : [];
    const ordersWithItems = new Set<string>();

    const mapMerchOrderStatus = (
      status: string | null | undefined,
    ): UnifiedTransaction["txStatus"] => {
      const s = (status || "").toLowerCase();
      if (s === "completed" || s === "delivered") return "completed";
      if (s === "shipped") return "shipped";
      if (s === "cancelled" || s === "refunded") return "cancelled";
      return "processing";
    };

    const mapMerchPayStatus = (
      status: string | null | undefined,
    ): UnifiedTransaction["paymentStatus"] => {
      const s = (status || "").toLowerCase();
      if (s === "paid" || s === "succeeded") return "paid";
      if (s === "refunded") return "refunded";
      if (s === "failed") return "failed";
      return "pending";
    };

    for (const item of items) {
      const ord = orderMap.get(item.order_id);
      if (!ord) continue;
      ordersWithItems.add(ord.id);
      const matchedProduct = item.product_id
        ? productMap.get(item.product_id)
        : undefined;
      const unitUsd = toUsdBase(item.unit_price, ord.currency || "PHP");
      const unitCostUsd = item.product_variant_id
        ? unitCostUsdByVariant.get(item.product_variant_id)
        : undefined;
      const qty = Number(item.quantity ?? 1);
      const auth = ord.user_id ? authById.get(ord.user_id) : undefined;
      const resolvedEmail =
        ord.email || auth?.email || "guest@merch.loxada.com";
      const resolvedName =
        (ord.email ? ord.email.split("@")[0] : null) ||
        auth?.fullName ||
        (auth?.email ? auth.email.split("@")[0] : null) ||
        "Customer";
      transactions.push({
        id: item.id,
        externalTxId: ord.order_number,
        orgSlug: "merchandise",
        orgName: "Merchandise (LOXADA ACM)",
        customerId: ord.user_id || resolvedEmail,
        customerName: resolvedName,
        customerEmail: resolvedEmail,
        titleName: matchedProduct?.series || "Loxada Merch",
        productName: `${item.product_name} (${item.selected_size})`,
        quantity: qty,
        unitPriceUsd: unitUsd,
        unitCostUsd,
        editionOrSize: item.selected_size || "One Size",
        totalAmountUsd: Number((unitUsd * qty).toFixed(2)),
        paymentMethod: ord.payment_method || "card",
        paymentStatus: mapMerchPayStatus(ord.payment_status),
        txStatus: mapMerchOrderStatus(ord.status),
        txDate: ord.created_at,
        source: "live_supabase",
      });
    }

    // Fallback for orders with no line items returned
    for (const ord of rawOrders) {
      if (ordersWithItems.has(ord.id)) continue;
      const totalUsd = toUsdBase(ord.total, ord.currency || "PHP");
      const auth = ord.user_id ? authById.get(ord.user_id) : undefined;
      const resolvedEmail =
        ord.email || auth?.email || "guest@merch.loxada.com";
      const resolvedName =
        (ord.email ? ord.email.split("@")[0] : null) ||
        auth?.fullName ||
        (auth?.email ? auth.email.split("@")[0] : null) ||
        "Customer";
      transactions.push({
        id: `merch-ord-${ord.id}`,
        externalTxId: ord.order_number,
        orgSlug: "merchandise",
        orgName: "Merchandise (LOXADA ACM)",
        customerId: ord.user_id || resolvedEmail,
        customerName: resolvedName,
        customerEmail: resolvedEmail,
        titleName: "Loxada Merch",
        productName: `Order ${ord.order_number}`,
        quantity: 1,
        unitPriceUsd: totalUsd,
        totalAmountUsd: totalUsd,
        paymentMethod: ord.payment_method || "card",
        paymentStatus: mapMerchPayStatus(ord.payment_status),
        txStatus: mapMerchOrderStatus(ord.status),
        txDate: ord.created_at,
        source: "live_supabase",
      });
    }

    qualityLogs.push({
      id: `dq-merch-orders-ok`,
      organizationSlug: "merchandise",
      severity: "info",
      ruleName: "LIVE_ORDERS_EXTRACTION",
      affectedTable: "orders, order_items",
      recordsAffected: transactions.length,
      message: `Extracted ${transactions.length} live order line items from ${rawOrders.length} Merchandise orders.`,
      createdAt: now,
    });
  } else {
    qualityLogs.push({
      id: `dq-merch-orders-rls`,
      organizationSlug: "merchandise",
      severity: "warning",
      ruleName: "RLS_PRIVILEGE_GUARD",
      affectedTable: "orders, profiles",
      recordsAffected: 0,
      message: ordersRes.ok
        ? "Merchandise orders returned 0 rows."
        : `Merchandise orders/profiles blocked (${ordersRes.status}): grant SELECT to service_role or supply a privileged key.`,
      createdAt: now,
    });
  }

  // Extract registered profiles independently of orders + guest buyers from orders
  const seenEmails = new Set<string>();
  const seenIds = new Set<string>();

  for (const prof of rawProfiles) {
    const uOrders = ordersByUser.get(prof.id) ?? [];
    if (prof.role === "admin" && uOrders.length === 0) continue;
    const auth = authById.get(prof.id);
    const email =
      uOrders[0]?.email || auth?.email || `${prof.id.slice(0, 8)}@merch.loxada.com`;
    const spent = uOrders.reduce(
      (s, o) => s + toUsdBase(o.total, o.currency || "PHP"),
      0,
    );
    seenIds.add(prof.id);
    seenEmails.add(email.toLowerCase());
    customers.push({
      id: prof.id,
      name:
        prof.full_name ||
        auth?.fullName ||
        (auth?.email ? auth.email.split("@")[0] : "Customer"),
      email,
      primaryOrgSlug: "merchandise",
      accountType: prof.role || "customer",
      accountStatus: "active",
      totalOrders: uOrders.length,
      totalSpentUsd: Number(spent.toFixed(2)),
      createdAt: prof.created_at || auth?.createdAt || undefined,
      lastSignInAt: auth?.lastSignInAt || undefined,
      lastActivityAt:
        uOrders[0]?.created_at ||
        auth?.lastSignInAt ||
        prof.created_at ||
        auth?.createdAt ||
        now,
      rfmSegment:
        spent > 200
          ? "Champions"
          : spent > 80
            ? "Loyal"
            : uOrders.length > 0
              ? "Potential"
              : "At-Risk",
    });
  }

  for (const au of authById.values()) {
    if (seenIds.has(au.id)) continue;
    if (au.role === "admin") continue;
    if (au.email && seenEmails.has(au.email.toLowerCase())) continue;
    const uOrders = ordersByUser.get(au.id) ?? [];
    const spent = uOrders.reduce(
      (s, o) => s + toUsdBase(o.total, o.currency || "PHP"),
      0,
    );
    const email = au.email || `${au.id.slice(0, 8)}@merch.loxada.com`;
    seenIds.add(au.id);
    seenEmails.add(email.toLowerCase());
    customers.push({
      id: au.id,
      name: au.fullName || email.split("@")[0] || "Customer",
      email,
      primaryOrgSlug: "merchandise",
      accountType: au.role || "customer",
      accountStatus: "active",
      totalOrders: uOrders.length,
      totalSpentUsd: Number(spent.toFixed(2)),
      createdAt: au.createdAt || undefined,
      lastSignInAt: au.lastSignInAt || undefined,
      lastActivityAt:
        uOrders[0]?.created_at || au.lastSignInAt || au.createdAt || now,
      rfmSegment:
        spent > 200
          ? "Champions"
          : spent > 80
            ? "Loyal"
            : uOrders.length > 0
              ? "Potential"
              : "At-Risk",
    });
  }

  for (const [em, emOrders] of ordersByEmail.entries()) {
    if (seenEmails.has(em)) continue;
    const first = emOrders[0];
    if (first?.user_id && seenIds.has(first.user_id)) continue;
    const spent = emOrders.reduce(
      (s, o) => s + toUsdBase(o.total, o.currency || "PHP"),
      0,
    );
    customers.push({
      id: first?.user_id || em,
      name: em.split("@")[0] || "Guest Buyer",
      email: em,
      primaryOrgSlug: "merchandise",
      accountType: "guest_buyer",
      accountStatus: "active",
      totalOrders: emOrders.length,
      totalSpentUsd: Number(spent.toFixed(2)),
      lastActivityAt: first?.created_at || now,
      rfmSegment:
        spent > 200 ? "Champions" : spent > 80 ? "Loyal" : "Potential",
    });
  }
  customers.sort((a, b) => b.totalSpentUsd - a.totalSpentUsd);

  if (customers.length > 0) {
    qualityLogs.push({
      id: `dq-merch-customers-ok`,
      organizationSlug: "merchandise",
      severity: "info",
      ruleName: "LIVE_CUSTOMERS_EXTRACTION",
      affectedTable: "profiles, orders",
      recordsAffected: customers.length,
      message: `Extracted ${customers.length} live Merchandise customer profiles/buyers.`,
      createdAt: now,
    });
  }

  const orderNumberById = new Map(rawOrders.map((o) => [o.id, o.order_number]));
  const orderCreatedById = new Map(rawOrders.map((o) => [o.id, o.created_at]));
  const supplierNameById = new Map(rawSuppliers.map((s) => [s.id, s.legal_name]));
  const receiptByPoId = new Map(rawReceipts.map((r) => [r.purchase_order_id, r]));
  const variantById = new Map(variants.map((v) => [v.id.replace(/^merch-var-/, ""), v]));

  const shipments: ShipmentRecord[] = rawShipments.map((sh) => {
    const ordCreated = orderCreatedById.get(sh.order_id) || sh.created_at;
    const shippedMs = sh.shipped_at ? new Date(sh.shipped_at).getTime() : NaN;
    const delivMs = sh.delivered_at ? new Date(sh.delivered_at).getTime() : NaN;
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
      id: sh.id,
      orgSlug: "merchandise",
      orderId: sh.order_id,
      orderNumber: orderNumberById.get(sh.order_id) || sh.order_id,
      carrier: sh.carrier || "Standard Courier",
      trackingNumber: sh.tracking_number ?? null,
      status: sh.status,
      shippedAt: sh.shipped_at ?? null,
      deliveredAt: sh.delivered_at ?? null,
      createdAt: ordCreated,
      waitDaysTotal,
      transitDays,
    };
  });

  const returns: ReturnRefundRecord[] = rawReturns.map((r) => ({
    id: r.id,
    orgSlug: "merchandise",
    orderId: orderNumberById.get(r.order_id) || r.order_id,
    reason: r.reason || "Customer Return",
    status: r.status,
    refundAmountUsd: toUsdBase(r.refund_amount, "PHP"),
    restock: Boolean(r.restock),
    createdAt: r.created_at,
  }));

  const supplierPos: SupplierPoRecord[] = rawPos.map((po) => {
    const rec = receiptByPoId.get(po.id);
    const orderedMs = new Date(po.ordered_at).getTime();
    const recMs = rec ? new Date(rec.received_at).getTime() : NaN;
    const leadDays =
      Number.isFinite(orderedMs) && Number.isFinite(recMs) && recMs >= orderedMs
        ? Number(((recMs - orderedMs) / 86400000).toFixed(1))
        : null;
    const isLate = Boolean(
      rec &&
        po.expected_on &&
        new Date(rec.received_at).getTime() >
          new Date(`${po.expected_on}T23:59:59Z`).getTime(),
    );
    return {
      id: po.id,
      orgSlug: "merchandise",
      poNumber: po.purchase_order_number,
      supplierName: supplierNameById.get(po.supplier_id) || "Supplier",
      status: po.status,
      orderedAt: po.ordered_at,
      expectedOn: po.expected_on ?? null,
      receivedAt: rec?.received_at ?? null,
      leadDays,
      isLate,
      totalCostUsd: Number((poTotalCostUsd.get(po.id) ?? 0).toFixed(2)),
    };
  });

  const inventoryMovements: InventoryMovementRecord[] = rawInvMovs.map((m) => {
    const matchedVar = variantById.get(m.product_variant_id);
    return {
      id: m.id,
      orgSlug: "merchandise",
      itemRef: m.product_variant_id,
      itemName: matchedVar
        ? `${matchedVar.productName} (${matchedVar.sizeOrFormat})`
        : `Variant ${m.product_variant_id.slice(0, 8)}`,
      movementType: m.movement_type,
      quantityChange: Number(m.quantity_change ?? 0),
      reason: m.reason || m.reference_type,
      createdAt: m.created_at,
    };
  });

  const orderStatusEvents: OrderStatusEventRecord[] = rawStatusHist.map((h) => ({
    id: h.id,
    orgSlug: "merchandise",
    orderId: h.order_id,
    orderNumber: orderNumberById.get(h.order_id) || h.order_id,
    fromStatus: h.from_status ?? null,
    toStatus: h.to_status,
    fromPaymentStatus: h.from_payment_status ?? null,
    toPaymentStatus: h.to_payment_status ?? null,
    reason: h.reason ?? null,
    createdAt: h.created_at,
  }));

  return {
    connected: true,
    products,
    variants,
    transactions,
    customers,
    suppliers: rawSuppliers.map((s) => ({
      externalId: s.id,
      name: s.legal_name,
      email: s.contact_email ?? null,
      status: s.verification_status || "active",
    })),
    shipments,
    returns,
    supplierPos,
    inventoryMovements,
    orderStatusEvents,
    ordersLiveAccessible,
    qualityLogs,
  };
}

export async function writeMerchProductThroughProxy(
  supabaseUrl: string,
  apiKey: string,
  mode: "create" | "update",
  payload: {
    externalId?: string;
    name: string;
    slug: string;
    series: string;
    category: string;
    price: number;
    sku?: string;
    sizes?: string[];
    is_active?: boolean;
    description?: string;
  },
): Promise<{ ok: boolean; status: number; error?: string; data?: unknown }> {
  const cleanBase = supabaseUrl.replace(/\/+$/, "");
  const seriesSlug = payload.series
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  // Superadmin inputs price in USD base; Merchandise stores prices in PHP
  const pricePhp = Number((Math.max(0, payload.price) * 58).toFixed(2));
  const parsedSizes =
    payload.sizes && payload.sizes.length > 0
      ? payload.sizes
      : ["S", "M", "L", "XL"];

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
          name: payload.name,
          slug: payload.slug,
          series: payload.series,
          series_slug: seriesSlug || "original",
          price: pricePhp,
          category: payload.category,
          sku: payload.sku || null,
          description: payload.description || "Managed via Loxada Superadmin",
          is_active: payload.is_active ?? true,
          images: [],
          sizes: parsedSizes,
          details: [],
          materials: "Heavyweight Cotton",
          audience: ["Unisex"],
          fit: "Relaxed",
          model_info: "Standard",
          weight: "320gsm",
          origin: "Tokyo / Manila",
          artwork: "Official Licensed",
          care: ["Machine wash cold"],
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
          name: payload.name,
          series: payload.series,
          series_slug: seriesSlug || "original",
          price: pricePhp,
          category: payload.category,
          sku: payload.sku || null,
          sizes: parsedSizes,
          ...(payload.description !== undefined
            ? { description: payload.description }
            : {}),
          is_active: payload.is_active ?? true,
          updated_at: new Date().toISOString(),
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

export async function writeMerchVariantStockThroughProxy(
  supabaseUrl: string,
  apiKey: string,
  variantId: string,
  newStock: number,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const cleanBase = supabaseUrl.replace(/\/+$/, "");
  try {
    const res = await fetch(
      `${cleanBase}/rest/v1/product_variants?id=eq.${encodeURIComponent(variantId)}`,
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
