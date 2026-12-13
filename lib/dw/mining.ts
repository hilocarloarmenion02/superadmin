import { isRealizedTransaction } from "@/lib/dw/olap";
import {
  AssociationRule,
  EngagementFactRecord,
  ForecastPoint,
  PrescriptiveDecision,
  SubscriptionFactRecord,
  UnifiedCustomer,
  UnifiedTransaction,
  UnifiedVariant,
} from "@/lib/types";

export interface RfmSegmentSummary {
  segment: UnifiedCustomer["rfmSegment"];
  count: number;
  avgSpendUsd: number;
  totalSpendUsd: number;
  sharePct: number;
}

export function computeRfmClusters(
  customers: UnifiedCustomer[],
): RfmSegmentSummary[] {
  const order: UnifiedCustomer["rfmSegment"][] = [
    "Champions",
    "Loyal",
    "Potential",
    "At-Risk",
  ];
  const totalCount = Math.max(customers.length, 1);

  return order.map((segment) => {
    const group = customers.filter((c) => c.rfmSegment === segment);
    const totalSpend = group.reduce((s, c) => s + c.totalSpentUsd, 0);
    return {
      segment,
      count: group.length,
      avgSpendUsd:
        group.length > 0 ? Number((totalSpend / group.length).toFixed(2)) : 0,
      totalSpendUsd: Number(totalSpend.toFixed(2)),
      sharePct: Number(((group.length / totalCount) * 100).toFixed(1)),
    };
  });
}

export function computeSalesForecast(
  transactions: UnifiedTransaction[],
  subscriptionFacts: SubscriptionFactRecord[],
): ForecastPoint[] {
  // Aggregate realized monthly revenue (store orders + active subscription MRR without double-counting Anime payment requests)
  const monthly = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.orgSlug === "anime" || !isRealizedTransaction(tx)) continue;
    const d = new Date(tx.txDate);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthly.set(key, (monthly.get(key) ?? 0) + tx.totalAmountUsd);
  }
  for (const sub of subscriptionFacts) {
    const d = new Date(sub.startedAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthly.set(key, (monthly.get(key) ?? 0) + sub.mrrUsd);
  }

  const keys = Array.from(monthly.keys()).sort();
  if (keys.length === 0) {
    return [];
  }

  // Keep up to the last 12 months for readable chart & regression stability
  const recentKeys = keys.slice(-12);
  const points = recentKeys.map((k, idx) => ({
    x: idx,
    label: k,
    y: Number((monthly.get(k) ?? 0).toFixed(2)),
  }));

  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const result: ForecastPoint[] = points.map((p) => {
    const trend = Math.max(0, intercept + slope * p.x);
    return {
      period: p.label,
      actualUsd: p.y,
      projectedUsd: Number(trend.toFixed(2)),
      lowerBoundUsd: Number((trend * 0.92).toFixed(2)),
      upperBoundUsd: Number((trend * 1.08).toFixed(2)),
    };
  });

  const lastDate = new Date(`${recentKeys[recentKeys.length - 1]}-01T00:00:00Z`);
  for (let step = 1; step <= 3; step++) {
    const future = new Date(lastDate);
    future.setUTCMonth(future.getUTCMonth() + step);
    const label = `${future.getUTCFullYear()}-${String(future.getUTCMonth() + 1).padStart(2, "0")} (Proj)`;
    const x = n - 1 + step;
    const proj = Math.max(0, intercept + slope * x);
    result.push({
      period: label,
      actualUsd: null,
      projectedUsd: Number(proj.toFixed(2)),
      lowerBoundUsd: Number((proj * (1 - 0.08 * step)).toFixed(2)),
      upperBoundUsd: Number((proj * (1 + 0.08 * step)).toFixed(2)),
    });
  }

  return result;
}

function isSyntheticPlaceholderEmail(email: string): boolean {
  const lower = email.toLowerCase();
  return (
    !lower.includes("@") ||
    lower.endsWith("@manga.loxada.com") ||
    lower.endsWith("@anime.loxada.com") ||
    lower.endsWith("@merch.loxada.com") ||
    lower === "guest@merch.loxada.com"
  );
}

export function computeAssociationRules(
  transactions: UnifiedTransaction[],
): AssociationRule[] {
  const rules: AssociationRule[] = [];
  const realized = transactions.filter(isRealizedTransaction);

  // 1. Cross-org co-occurrence by normalized real email address
  const byEmail = new Map<string, Set<string>>();
  for (const tx of realized) {
    if (!tx.customerEmail || isSyntheticPlaceholderEmail(tx.customerEmail)) {
      continue;
    }
    const em = tx.customerEmail.toLowerCase().trim();
    const set = byEmail.get(em) ?? new Set<string>();
    set.add(tx.orgSlug);
    byEmail.set(em, set);
  }

  const totalRealBuyers = Math.max(byEmail.size, 1);
  let mangaAndMerch = 0;
  let mangaBuyers = 0;
  let merchBuyers = 0;

  for (const orgs of byEmail.values()) {
    if (orgs.has("manga")) mangaBuyers += 1;
    if (orgs.has("merchandise")) merchBuyers += 1;
    if (orgs.has("manga") && orgs.has("merchandise")) mangaAndMerch += 1;
  }

  if (mangaAndMerch > 0 && mangaBuyers > 0 && merchBuyers > 0) {
    const support = (mangaAndMerch / totalRealBuyers) * 100;
    const confidence = (mangaAndMerch / mangaBuyers) * 100;
    const expected = merchBuyers / totalRealBuyers;
    const lift = expected > 0 ? confidence / 100 / expected : 1;
    rules.push({
      antecedent: "Manga & Light Novel Buyer",
      consequent: "Merchandise (LOXADA ACM) Buyer",
      supportPct: Number(support.toFixed(1)),
      confidencePct: Number(confidence.toFixed(1)),
      lift: Number(lift.toFixed(2)),
      insight: `${mangaAndMerch} matched customer emails purchased from both Manga and Merchandise.`,
    });
  }

  // 2. Within-order product bundle analysis across multi-item orders
  const itemsByOrder = new Map<string, Set<string>>();
  for (const tx of realized) {
    if (tx.orgSlug === "anime") continue;
    const cleanItem = tx.productName.replace(/\s*\([^)]+\)\s*$/, "").trim();
    if (!cleanItem || cleanItem.startsWith("Order ")) continue;
    const ordKey = `${tx.orgSlug}:${tx.externalTxId}`;
    const set = itemsByOrder.get(ordKey) ?? new Set<string>();
    set.add(cleanItem);
    itemsByOrder.set(ordKey, set);
  }

  const totalOrders = itemsByOrder.size;
  if (totalOrders > 0) {
    const itemCount = new Map<string, number>();
    const pairCount = new Map<string, { a: string; b: string; count: number }>();

    for (const items of itemsByOrder.values()) {
      const list = Array.from(items).sort();
      for (const item of list) {
        itemCount.set(item, (itemCount.get(item) ?? 0) + 1);
      }
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < Math.min(list.length, 6); j++) {
          const a = list[i];
          const b = list[j];
          const pk = `${a}|||${b}`;
          const prev = pairCount.get(pk) ?? { a, b, count: 0 };
          prev.count += 1;
          pairCount.set(pk, prev);
        }
      }
    }

    const topPairs = Array.from(pairCount.values())
      .filter((p) => p.count >= 2)
      .sort((x, y) => y.count - x.count)
      .slice(0, 5);

    for (const pair of topPairs) {
      const countA = itemCount.get(pair.a) ?? 1;
      const countB = itemCount.get(pair.b) ?? 1;
      const support = (pair.count / totalOrders) * 100;
      const confidence = (pair.count / countA) * 100;
      const probB = countB / totalOrders;
      const lift = probB > 0 ? confidence / 100 / probB : 1;

      rules.push({
        antecedent: pair.a,
        consequent: pair.b,
        supportPct: Number(support.toFixed(1)),
        confidencePct: Number(confidence.toFixed(1)),
        lift: Number(lift.toFixed(2)),
        insight: `Bought together in ${pair.count} multi-item orders (${confidence.toFixed(0)}% attach rate) — candidate for bundle pricing.`,
      });
    }
  }

  return rules;
}

export function generateLivePrescriptiveDecisions(
  variants: UnifiedVariant[],
  transactions: UnifiedTransaction[],
  subscriptionFacts: SubscriptionFactRecord[],
  engagementFacts: EngagementFactRecord[],
): PrescriptiveDecision[] {
  const list: PrescriptiveDecision[] = [];

  // 1. Merchandise Stockout / Restock Alert
  const merchVariants = variants.filter((v) => v.orgSlug === "merchandise");
  const outOfStock = merchVariants.filter((v) => v.stock <= 0);
  const lowStock = merchVariants.filter(
    (v) => v.stock > 0 && v.stock <= v.reorderThreshold,
  );
  if (outOfStock.length > 0 || lowStock.length > 0) {
    const sampleNames = Array.from(
      new Set(
        [...outOfStock, ...lowStock].slice(0, 3).map((v) => v.productName),
      ),
    ).join(", ");
    list.push({
      id: "live-merch-restock",
      title: "Restock Out-of-Stock Merchandise Size Variants",
      category: "inventory_restock",
      targetOrgSlug: "merchandise",
      supportingMetrics: {
        "Out of Stock": `${outOfStock.length} variants`,
        "Low Stock": `${lowStock.length} variants`,
      },
      recommendationText: `${outOfStock.length} size variants are at 0 units and ${lowStock.length} are at/below threshold (including ${sampleNames || "top apparel"}). Issue supplier restock orders for depleted sizes.`,
      status: "pending",
    });
  }

  // 2. Merchandise Order Cancellation Rate Alert
  const merchTxs = transactions.filter((t) => t.orgSlug === "merchandise");
  const merchCancelled = merchTxs.filter((t) => t.txStatus === "cancelled");
  if (merchTxs.length >= 10) {
    const cancelRate = (merchCancelled.length / merchTxs.length) * 100;
    if (cancelRate >= 10) {
      const lostUsd = merchCancelled.reduce((s, t) => s + t.totalAmountUsd, 0);
      list.push({
        id: "live-merch-cancellations",
        title: "Reduce Merchandise Order Cancellations",
        category: "pricing_promo",
        targetOrgSlug: "merchandise",
        supportingMetrics: {
          "Cancellation Rate": `${cancelRate.toFixed(1)}%`,
          "Cancelled Items": merchCancelled.length,
          "Unrealized Value": `$${lostUsd.toFixed(0)}`,
        },
        recommendationText: `${merchCancelled.length} of ${merchTxs.length} Merchandise order items are cancelled (${cancelRate.toFixed(1)}%). Review pending payment timeouts and out-of-stock checkout holds.`,
        status: "pending",
      });
    }
  }

  // 3. Anime Pending Payment Requests & Renewals
  const pendingAnimePay = transactions.filter(
    (t) => t.orgSlug === "anime" && t.paymentStatus === "pending",
  );
  const expiringAnime = subscriptionFacts.reduce(
    (s, f) => s + (f.expiringSoonCount ?? 0),
    0,
  );
  if (pendingAnimePay.length > 0 || expiringAnime > 0) {
    list.push({
      id: "live-anime-payments",
      title: "Verify Pending Anime GCash Payments & Renewals",
      category: "anime_license",
      targetOrgSlug: "anime",
      supportingMetrics: {
        "Pending Payments": pendingAnimePay.length,
        "Expiring (7d)": expiringAnime,
      },
      recommendationText: `${pendingAnimePay.length} Anime payment request(s) await receipt verification and ${expiringAnime} subscription(s) renew within 7 days. Approve verified receipts to unlock subscriber access.`,
      status: "pending",
    });
  }

  // 4. Manga Top-Followed IP Cross-Merchandising Opportunity
  const topManga = engagementFacts
    .filter((e) => e.orgSlug === "manga" && e.followsOrFavorites > 0)
    .sort((a, b) => b.followsOrFavorites - a.followsOrFavorites)[0];
  if (topManga) {
    list.push({
      id: "live-manga-merch-synergy",
      title: `Launch Apparel Drop for Top Manga IP: ${topManga.titleName}`,
      category: "merchandise_drop",
      targetOrgSlug: "merchandise",
      supportingMetrics: {
        "Series Follows": topManga.followsOrFavorites,
        "Chapters Live": topManga.episodeOrChapterCount,
      },
      recommendationText: `"${topManga.titleName}" leads Manga reader engagement with ${topManga.followsOrFavorites} series follows across ${topManga.episodeOrChapterCount} chapters. Prioritize official LOXADA ACM merchandise tie-ins.`,
      status: "pending",
    });
  }

  return list;
}
