import {
  DEFAULT_ASSOCIATION_RULES,
  DEFAULT_FORECAST,
} from "@/lib/connectors/sandbox";
import {
  AssociationRule,
  ForecastPoint,
  SubscriptionFactRecord,
  UnifiedCustomer,
  UnifiedTransaction,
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
  // Aggregate historical monthly totals from combined sales + subscription MRR
  const monthly = new Map<string, number>();

  for (const tx of transactions) {
    const d = new Date(tx.txDate);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthly.set(key, (monthly.get(key) ?? 0) + tx.totalAmountUsd);
  }
  for (const sub of subscriptionFacts) {
    const d = new Date(sub.startedAt);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthly.set(key, (monthly.get(key) ?? 0) + sub.mrrUsd);
  }

  const keys = Array.from(monthly.keys()).sort();
  if (keys.length < 3) {
    return DEFAULT_FORECAST;
  }

  const points = keys.map((k, idx) => ({
    x: idx,
    label: k,
    y: Number((monthly.get(k) ?? 0).toFixed(2)),
  }));

  // Simple Ordinary Least Squares (OLS) Linear Regression for Topic 7 Predictive BI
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

  // Project next 3 months
  const lastDate = new Date(`${keys[keys.length - 1]}-01T00:00:00Z`);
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

export function computeAssociationRules(
  transactions: UnifiedTransaction[],
): AssociationRule[] {
  // Compute real customer co-occurrence across organizations when multi-org data exists
  const byCustomer = new Map<string, Set<string>>();
  for (const tx of transactions) {
    const set = byCustomer.get(tx.customerId) ?? new Set<string>();
    set.add(tx.orgSlug);
    byCustomer.set(tx.customerId, set);
  }

  const totalCustomers = Math.max(byCustomer.size, 1);
  let mangaAndMerch = 0;
  let mangaOnly = 0;
  let merchOnly = 0;

  for (const orgs of byCustomer.values()) {
    if (orgs.has("manga")) mangaOnly += 1;
    if (orgs.has("merchandise")) merchOnly += 1;
    if (orgs.has("manga") && orgs.has("merchandise")) mangaAndMerch += 1;
  }

  if (mangaAndMerch > 0 && mangaOnly > 0 && merchOnly > 0) {
    const support = (mangaAndMerch / totalCustomers) * 100;
    const confidence = (mangaAndMerch / mangaOnly) * 100;
    const expected = merchOnly / totalCustomers;
    const lift = expected > 0 ? confidence / 100 / expected : 1.5;

    return [
      {
        antecedent: "Manga & Light Novel Buyer",
        consequent: "Merchandise (LOXADA ACM) Buyer",
        supportPct: Number(support.toFixed(1)),
        confidencePct: Number(confidence.toFixed(1)),
        lift: Number(Math.max(lift, 1.05).toFixed(2)),
        insight: `${mangaAndMerch} of ${mangaOnly} Manga readers also purchased physical merchandise in the central warehouse.`,
      },
      ...DEFAULT_ASSOCIATION_RULES.slice(0, 2),
    ];
  }

  return DEFAULT_ASSOCIATION_RULES;
}
