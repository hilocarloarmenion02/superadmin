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

export interface MerchExtractionResult {
  connected: boolean;
  products: UnifiedProduct[];
  variants: UnifiedVariant[];
  transactions: UnifiedTransaction[];
  customers: UnifiedCustomer[];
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
      ordersLiveAccessible: false,
      qualityLogs: [
        {
          id: `dq-merch-nokey`,
          organizationSlug: "merchandise",
          severity: "warning",
          ruleName: "CONNECTOR_CREDENTIALS_CHECK",
          affectedTable: "org_connectors",
          recordsAffected: 0,
          message:
            "Merchandise Supabase URL or key missing; using sandbox fallback data.",
          createdAt: now,
        },
      ],
      error: "Missing Merchandise Supabase credentials",
    };
  }

  const [prodRes, varRes] = await Promise.all([
    fetchSupabaseRest<MerchProductRow>(
      url,
      key,
      "products?select=id,slug,name,series,series_slug,price,category,images,tag,sizes,description,materials,department,is_active,sku,created_at,updated_at&order=id.asc&limit=200",
    ),
    fetchSupabaseRest<MerchVariantRow>(
      url,
      key,
      "product_variants?select=id,product_id,size,stock,reserved_stock,created_at,updated_at&limit=500",
    ),
  ]);

  if (!prodRes.ok || !prodRes.data) {
    return {
      connected: false,
      products: [],
      variants: [],
      transactions: [],
      customers: [],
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
    const priceNum = Number(p.price ?? 0);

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
      priceUsd: Number.isFinite(priceNum) ? priceNum : 0,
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
      unitPriceUsd: Number(parent?.price ?? 0),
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

  // Attempt live orders/order_items/profiles (requires service_role or admin JWT due to is_admin() RLS)
  const [ordersRes, orderItemsRes, profilesRes] = await Promise.all([
    fetchSupabaseRest<MerchOrderRow>(
      url,
      key,
      "orders?select=id,order_number,user_id,email,status,payment_status,payment_method,currency,total,created_at&order=created_at.desc&limit=100",
    ),
    fetchSupabaseRest<MerchOrderItemRow>(
      url,
      key,
      "order_items?select=id,order_id,product_id,product_name,unit_price,quantity,selected_size,created_at&limit=300",
    ),
    fetchSupabaseRest<MerchProfileRow>(
      url,
      key,
      "profiles?select=id,full_name,role,created_at&limit=100",
    ),
  ]);

  const ordersLiveAccessible = Boolean(ordersRes.ok && ordersRes.data);
  const transactions: UnifiedTransaction[] = [];
  const customers: UnifiedCustomer[] = [];

  if (ordersLiveAccessible && ordersRes.data) {
    const orderMap = new Map<string, MerchOrderRow>();
    for (const o of ordersRes.data) orderMap.set(o.id, o);

    const items = orderItemsRes.ok && orderItemsRes.data ? orderItemsRes.data : [];
    for (const item of items) {
      const ord = orderMap.get(item.order_id);
      if (!ord) continue;
      const matchedProduct = item.product_id
        ? productMap.get(item.product_id)
        : undefined;
      const unitPrice = Number(item.unit_price ?? 0);
      const qty = Number(item.quantity ?? 1);
      transactions.push({
        id: item.id,
        externalTxId: ord.order_number,
        orgSlug: "merchandise",
        orgName: "Merchandise (LOXADA ACM)",
        customerId: ord.user_id || ord.email,
        customerName: ord.email.split("@")[0],
        customerEmail: ord.email,
        titleName: matchedProduct?.series || "Loxada Merch",
        productName: `${item.product_name} (${item.selected_size})`,
        quantity: qty,
        unitPriceUsd: unitPrice,
        totalAmountUsd: Number((unitPrice * qty).toFixed(2)),
        paymentMethod: ord.payment_method || "card",
        paymentStatus:
          (ord.payment_status as UnifiedTransaction["paymentStatus"]) || "paid",
        txStatus:
          (ord.status as UnifiedTransaction["txStatus"]) || "completed",
        txDate: ord.created_at,
        source: "live_supabase",
      });
    }

    if (profilesRes.ok && profilesRes.data) {
      for (const prof of profilesRes.data) {
        const userOrders = ordersRes.data.filter((o) => o.user_id === prof.id);
        const spent = userOrders.reduce((s, o) => s + Number(o.total ?? 0), 0);
        customers.push({
          id: prof.id,
          name: prof.full_name || "Customer",
          email: userOrders[0]?.email || `${prof.id.slice(0, 8)}@merch.loxada.com`,
          primaryOrgSlug: "merchandise",
          accountType: prof.role || "customer",
          accountStatus: "active",
          totalOrders: userOrders.length,
          totalSpentUsd: Number(spent.toFixed(2)),
          lastActivityAt: userOrders[0]?.created_at || prof.created_at,
          rfmSegment:
            spent > 200 ? "Champions" : spent > 80 ? "Loyal" : "Potential",
        });
      }
    }

    qualityLogs.push({
      id: `dq-merch-orders-ok`,
      organizationSlug: "merchandise",
      severity: "info",
      ruleName: "LIVE_ORDERS_EXTRACTION",
      affectedTable: "orders, order_items, profiles",
      recordsAffected: transactions.length,
      message: `Extracted ${transactions.length} live order line items and ${customers.length} customer profiles.`,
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
      message:
        "Merchandise orders/profiles blocked by is_admin() RLS using publishable key. Using staging transactions linked to live Merchandise products until secret/service_role key is added.",
      createdAt: now,
    });
  }

  return {
    connected: true,
    products,
    variants,
    transactions,
    customers,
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
    is_active?: boolean;
    description?: string;
  },
): Promise<{ ok: boolean; status: number; error?: string; data?: unknown }> {
  const cleanBase = supabaseUrl.replace(/\/+$/, "");
  const seriesSlug = payload.series
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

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
          price: payload.price,
          category: payload.category,
          sku: payload.sku || null,
          description: payload.description || "Managed via Loxada Superadmin",
          is_active: payload.is_active ?? true,
          images: [],
          sizes: ["S", "M", "L", "XL"],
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
          price: payload.price,
          category: payload.category,
          sku: payload.sku || null,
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
