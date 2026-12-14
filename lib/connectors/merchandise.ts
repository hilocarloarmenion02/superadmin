import {
  EtlQualityLog,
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
  ordersLiveAccessible: boolean;
  qualityLogs: EtlQualityLog[];
  error?: string;
}

async function fetchSupabaseRest<T>(
  baseUrl: string,
  apiKey: string,
  path: string,
): Promise<{ ok: boolean; status: number; data: T[] | null; error?: string }> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const res = await fetch(`${cleanBase}/rest/v1/${path}`, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text();
      return { ok: false, status: res.status, data: null, error: text };
    }
    const json = (await res.json()) as T[];
    return { ok: true, status: res.status, data: json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

async function fetchSupabaseRestAll<T>(
  baseUrl: string,
  apiKey: string,
  basePath: string,
  pageSize = 1000,
  maxRows = 5000,
): Promise<{ ok: boolean; status: number; data: T[] | null; error?: string }> {
  const all: T[] = [];
  let offset = 0;
  let lastStatus = 200;

  while (offset < maxRows) {
    const sep = basePath.includes("?") ? "&" : "?";
    const res = await fetchSupabaseRest<T>(
      baseUrl,
      apiKey,
      `${basePath}${sep}limit=${pageSize}&offset=${offset}`,
    );
    if (!res.ok || !res.data) {
      if (offset === 0) return res;
      break;
    }
    lastStatus = res.status;
    all.push(...res.data);
    if (res.data.length < pageSize) break;
    offset += pageSize;
  }

  return { ok: true, status: lastStatus, data: all };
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
      1000,
      3000,
    ),
    fetchSupabaseRestAll<MerchVariantRow>(
      url,
      key,
      "product_variants?select=id,product_id,size,stock,reserved_stock,created_at,updated_at&order=id.asc",
      1000,
      3000,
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

  // Attempt live orders/order_items/profiles/supplier_registry (requires service_role or admin JWT)
  const [ordersRes, orderItemsRes, profilesRes, suppliersRes] = await Promise.all([
    fetchSupabaseRestAll<MerchOrderRow>(
      url,
      key,
      "orders?select=id,order_number,user_id,email,status,payment_status,payment_method,currency,total,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchOrderItemRow>(
      url,
      key,
      "order_items?select=id,order_id,product_id,product_name,unit_price,quantity,selected_size,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<MerchProfileRow>(
      url,
      key,
      "profiles?select=id,full_name,role,created_at&order=created_at.desc",
      1000,
      3000,
    ),
    fetchSupabaseRest<MerchSupplierRow>(
      url,
      key,
      "supplier_registry?select=id,legal_name,contact_email,verification_status&limit=100",
    ),
  ]);

  const rawSuppliers =
    suppliersRes.ok && suppliersRes.data ? suppliersRes.data : [];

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
      const qty = Number(item.quantity ?? 1);
      transactions.push({
        id: item.id,
        externalTxId: ord.order_number,
        orgSlug: "merchandise",
        orgName: "Merchandise (LOXADA ACM)",
        customerId: ord.user_id || ord.email,
        customerName: ord.email ? ord.email.split("@")[0] : "Customer",
        customerEmail: ord.email || "guest@merch.loxada.com",
        titleName: matchedProduct?.series || "Loxada Merch",
        productName: `${item.product_name} (${item.selected_size})`,
        quantity: qty,
        unitPriceUsd: unitUsd,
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
      transactions.push({
        id: `merch-ord-${ord.id}`,
        externalTxId: ord.order_number,
        orgSlug: "merchandise",
        orgName: "Merchandise (LOXADA ACM)",
        customerId: ord.user_id || ord.email,
        customerName: ord.email ? ord.email.split("@")[0] : "Customer",
        customerEmail: ord.email || "guest@merch.loxada.com",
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
    const email =
      uOrders[0]?.email || `${prof.id.slice(0, 8)}@merch.loxada.com`;
    const spent = uOrders.reduce(
      (s, o) => s + toUsdBase(o.total, o.currency || "PHP"),
      0,
    );
    seenIds.add(prof.id);
    seenEmails.add(email.toLowerCase());
    customers.push({
      id: prof.id,
      name: prof.full_name || "Customer",
      email,
      primaryOrgSlug: "merchandise",
      accountType: prof.role || "customer",
      accountStatus: "active",
      totalOrders: uOrders.length,
      totalSpentUsd: Number(spent.toFixed(2)),
      lastActivityAt: uOrders[0]?.created_at || prof.created_at,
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
