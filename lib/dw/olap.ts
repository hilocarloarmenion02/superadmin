import {
  EngagementFactRecord,
  SubscriptionFactRecord,
  UnifiedProduct,
  UnifiedTransaction,
} from "@/lib/types";

export type TimeframeKey = "all" | "30d" | "90d" | "ytd";

export type OlapRowDim =
  | "organization"
  | "series"
  | "category"
  | "customer"
  | "product"
  | "year"
  | "quarter"
  | "month"
  | "payment_method"
  | "tx_status";

export type OlapColDim =
  | "none"
  | "organization"
  | "year"
  | "quarter"
  | "month"
  | "series"
  | "category";

export type OlapMeasure =
  | "revenue_usd"
  | "units_sold"
  | "tx_count"
  | "avg_order_usd";

export type SubOlapRowDim = "plan" | "payment_status" | "payment_method" | "month";
export type SubOlapMeasure = "active_subs" | "total_subs" | "mrr_usd" | "payment_amount_usd" | "request_count";

export type EngOlapRowDim = "organization" | "series";
export type EngOlapMeasure = "episodes_chapters" | "follows_favorites" | "views" | "avg_rating";

export interface OlapFilter {
  orgSlug?: string;
  year?: string;
  quarter?: string;
  month?: string;
  series?: string;
  category?: string;
  search?: string;
  timeframe?: TimeframeKey;
  includeCancelled?: boolean;
  excludeAnime?: boolean;
  sortBy?: "value_desc" | "alpha";
}

export interface OlapPivotResult {
  rows: string[];
  cols: string[];
  matrix: Record<string, Record<string, number>>;
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
  cellCount: number;
}

export function isRealizedTransaction(tx: UnifiedTransaction): boolean {
  return (
    tx.txStatus !== "cancelled" &&
    tx.paymentStatus !== "failed" &&
    tx.paymentStatus !== "refunded"
  );
}

export function getTimeframeBounds(
  timeframe: TimeframeKey,
  anchorMs = Date.now(),
): { startMs: number; prevStartMs: number; prevEndMs: number } | null {
  if (timeframe === "all") return null;
  const dayMs = 24 * 60 * 60 * 1000;
  if (timeframe === "30d" || timeframe === "90d") {
    const days = timeframe === "30d" ? 30 : 90;
    const span = days * dayMs;
    return {
      startMs: anchorMs - span,
      prevStartMs: anchorMs - 2 * span,
      prevEndMs: anchorMs - span,
    };
  }
  // ytd (current UTC year start to anchorMs vs same span previous year)
  const anchorDate = new Date(anchorMs);
  const yearStart = Date.UTC(anchorDate.getUTCFullYear(), 0, 1);
  const elapsed = anchorMs - yearStart;
  const prevYearStart = Date.UTC(anchorDate.getUTCFullYear() - 1, 0, 1);
  return {
    startMs: yearStart,
    prevStartMs: prevYearStart,
    prevEndMs: prevYearStart + elapsed,
  };
}

export function filterTransactionsByTimeframe(
  transactions: UnifiedTransaction[],
  timeframe: TimeframeKey,
  anchorMs = Date.now(),
): UnifiedTransaction[] {
  const bounds = getTimeframeBounds(timeframe, anchorMs);
  if (!bounds) {
    return transactions.filter((tx) => {
      const ms = new Date(tx.txDate).getTime();
      return !Number.isFinite(ms) || ms <= anchorMs;
    });
  }
  return transactions.filter((tx) => {
    const ms = new Date(tx.txDate).getTime();
    return Number.isFinite(ms) && ms >= bounds.startMs && ms <= anchorMs;
  });
}

export function computePeriodGrowthPct(
  transactions: UnifiedTransaction[],
  timeframe: TimeframeKey,
  anchorMs = Date.now(),
): number | null {
  const bounds = getTimeframeBounds(timeframe, anchorMs);
  if (!bounds) return null;

  let currentRev = 0;
  let prevRev = 0;
  for (const tx of transactions) {
    if (tx.orgSlug === "anime" || !isRealizedTransaction(tx)) continue;
    const ms = new Date(tx.txDate).getTime();
    if (!Number.isFinite(ms)) continue;
    if (ms >= bounds.startMs && ms <= anchorMs) {
      currentRev += tx.totalAmountUsd;
    } else if (ms >= bounds.prevStartMs && ms < bounds.prevEndMs) {
      prevRev += tx.totalAmountUsd;
    }
  }
  if (prevRev <= 0) return null;
  return Number((((currentRev - prevRev) / prevRev) * 100).toFixed(1));
}

export function getOlapDimValue(
  tx: UnifiedTransaction,
  productByName: Map<string, UnifiedProduct>,
  dim: OlapRowDim | OlapColDim,
): string {
  if (dim === "none") return "All";
  const d = new Date(tx.txDate);
  const year = String(d.getUTCFullYear());
  const monthNum = d.getUTCMonth() + 1;
  const quarter = `${year} Q${Math.ceil(monthNum / 3)}`;
  const month = `${year}-${String(monthNum).padStart(2, "0")}`;

  switch (dim) {
    case "organization":
      return tx.orgName;
    case "series":
      return tx.titleName || "Original IP";
    case "category": {
      const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "");
      return productByName.get(cleanName)?.category || "General";
    }
    case "customer":
      return tx.customerEmail && !tx.customerEmail.endsWith(".loxada.com")
        ? `${tx.customerName} (${tx.customerEmail})`
        : tx.customerName || tx.customerId || "Guest Customer";
    case "product":
      return tx.productName.replace(/\s*\([^)]+\)\s*$/, "") || tx.productName;
    case "year":
      return year;
    case "quarter":
      return quarter;
    case "month":
      return month;
    case "payment_method":
      return tx.paymentMethod || "Card";
    case "tx_status":
      return tx.txStatus;
    default:
      return "All";
  }
}

function buildPivotResult<T>(
  items: T[],
  getRow: (item: T) => string,
  getCol: (item: T) => string,
  getMetrics: (item: T) => { primary: number; secondary: number; count: number },
  isAverageMeasure: boolean,
  sortBy: "value_desc" | "alpha" = "alpha",
): OlapPivotResult {
  const sumMap: Record<
    string,
    Record<string, { primary: number; secondary: number; cnt: number }>
  > = {};
  const rowSet = new Set<string>();
  const colSet = new Set<string>();

  for (const item of items) {
    const rKey = getRow(item);
    const cKey = getCol(item);
    const m = getMetrics(item);
    rowSet.add(rKey);
    colSet.add(cKey);
    sumMap[rKey] ??= {};
    sumMap[rKey][cKey] ??= { primary: 0, secondary: 0, cnt: 0 };
    sumMap[rKey][cKey].primary += m.primary;
    sumMap[rKey][cKey].secondary += m.secondary;
    sumMap[rKey][cKey].cnt += m.count;
  }

  const rows = Array.from(rowSet).sort();
  const cols = Array.from(colSet).sort();

  const pickVal = (
    cell: { primary: number; secondary: number; cnt: number } | undefined,
  ) => {
    if (!cell) return 0;
    if (isAverageMeasure) {
      return cell.cnt > 0 ? Number((cell.primary / cell.cnt).toFixed(2)) : 0;
    }
    return Number(cell.primary.toFixed(2));
  };

  const matrix: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  let grandPrimary = 0;
  let grandSecondary = 0;
  let grandCnt = 0;

  for (const c of cols) colTotals[c] = 0;

  for (const r of rows) {
    matrix[r] = {};
    let rPri = 0;
    let rSec = 0;
    let rCnt = 0;
    for (const c of cols) {
      const cell = sumMap[r]?.[c];
      const val = pickVal(cell);
      matrix[r][c] = val;
      if (cell) {
        rPri += cell.primary;
        rSec += cell.secondary;
        rCnt += cell.cnt;
        grandPrimary += cell.primary;
        grandSecondary += cell.secondary;
        grandCnt += cell.cnt;
        colTotals[c] = Number((colTotals[c] + val).toFixed(2));
      }
    }
    rowTotals[r] = pickVal({ primary: rPri, secondary: rSec, cnt: rCnt });
  }

  if (isAverageMeasure) {
    for (const c of cols) {
      let cPri = 0;
      let cCnt = 0;
      for (const r of rows) {
        const cell = sumMap[r]?.[c];
        if (cell) {
          cPri += cell.primary;
          cCnt += cell.cnt;
        }
      }
      colTotals[c] = cCnt > 0 ? Number((cPri / cCnt).toFixed(2)) : 0;
    }
  }

  const grandTotal = pickVal({
    primary: grandPrimary,
    secondary: grandSecondary,
    cnt: grandCnt,
  });

  const sortedRows =
    sortBy === "value_desc"
      ? [...rows].sort((a, b) => (rowTotals[b] ?? 0) - (rowTotals[a] ?? 0))
      : rows;

  return {
    rows: sortedRows,
    cols,
    matrix,
    rowTotals,
    colTotals,
    grandTotal,
    cellCount: items.length,
  };
}

export function filterOlapTransactions(
  transactions: UnifiedTransaction[],
  products: UnifiedProduct[],
  filters: OlapFilter,
): UnifiedTransaction[] {
  const productByName = new Map<string, UnifiedProduct>();
  for (const p of products) {
    productByName.set(p.name, p);
  }

  const timeFiltered = filters.timeframe
    ? filterTransactionsByTimeframe(transactions, filters.timeframe)
    : transactions;

  const qSearch = (filters.search || "").toLowerCase().trim();

  return timeFiltered.filter((tx) => {
    if (filters.excludeAnime && tx.orgSlug === "anime") return false;
    if (!filters.includeCancelled && !isRealizedTransaction(tx)) return false;
    if (
      filters.orgSlug &&
      filters.orgSlug !== "all" &&
      tx.orgSlug !== filters.orgSlug
    ) {
      return false;
    }
    const d = new Date(tx.txDate);
    const y = String(d.getUTCFullYear());
    const mNum = d.getUTCMonth() + 1;
    const q = `Q${Math.ceil(mNum / 3)}`;
    const ym = `${y}-${String(mNum).padStart(2, "0")}`;

    if (filters.year && filters.year !== "all" && y !== filters.year) {
      return false;
    }
    if (filters.quarter && filters.quarter !== "all" && q !== filters.quarter) {
      return false;
    }
    if (filters.month && filters.month !== "all" && ym !== filters.month) {
      return false;
    }
    if (
      filters.series &&
      filters.series !== "all" &&
      tx.titleName !== filters.series
    ) {
      return false;
    }
    if (filters.category && filters.category !== "all") {
      const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "");
      const cat = productByName.get(cleanName)?.category || "General";
      if (cat !== filters.category) return false;
    }
    if (qSearch) {
      const matches =
        tx.customerName.toLowerCase().includes(qSearch) ||
        tx.customerEmail.toLowerCase().includes(qSearch) ||
        tx.productName.toLowerCase().includes(qSearch) ||
        tx.titleName.toLowerCase().includes(qSearch) ||
        tx.externalTxId.toLowerCase().includes(qSearch);
      if (!matches) return false;
    }
    return true;
  });
}

export function computeOlapPivot(
  transactions: UnifiedTransaction[],
  products: UnifiedProduct[],
  rowDim: OlapRowDim,
  colDim: OlapColDim,
  measure: OlapMeasure,
  filters: OlapFilter,
): OlapPivotResult {
  const productByName = new Map<string, UnifiedProduct>();
  for (const p of products) {
    productByName.set(p.name, p);
  }

  const filtered = filterOlapTransactions(transactions, products, filters);

  return buildPivotResult(
    filtered,
    (tx) => getOlapDimValue(tx, productByName, rowDim),
    (tx) => getOlapDimValue(tx, productByName, colDim),
    (tx) => ({
      primary:
        measure === "units_sold"
          ? tx.quantity
          : measure === "tx_count"
            ? 1
            : tx.totalAmountUsd,
      secondary: tx.quantity,
      count: 1,
    }),
    measure === "avg_order_usd",
    filters.sortBy ?? "value_desc",
  );
}

export function computeSubscriptionOlapPivot(
  transactions: UnifiedTransaction[],
  subscriptionFacts: SubscriptionFactRecord[],
  mode: "plans" | "payments",
  rowDim: SubOlapRowDim,
  measure: SubOlapMeasure,
): OlapPivotResult {
  if (mode === "plans") {
    return buildPivotResult(
      subscriptionFacts,
      (s) => s.subscriptionType.toUpperCase(),
      () => "Active Plans",
      (s) => ({
        primary:
          measure === "active_subs"
            ? s.activeCount
            : measure === "total_subs"
              ? s.subscriptionCount
              : s.mrrUsd,
        secondary: s.subscriptionCount,
        count: 1,
      }),
      false,
    );
  }

  const animeTxs = transactions.filter((t) => t.orgSlug === "anime");
  return buildPivotResult(
    animeTxs,
    (tx) => {
      if (rowDim === "plan") return (tx.titleName || "Plan").toUpperCase();
      if (rowDim === "payment_status") return tx.paymentStatus;
      if (rowDim === "payment_method") return tx.paymentMethod;
      const d = new Date(tx.txDate);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    },
    (tx) => tx.paymentStatus.toUpperCase(),
    (tx) => ({
      primary: measure === "request_count" ? 1 : tx.totalAmountUsd,
      secondary: 1,
      count: 1,
    }),
    false,
  );
}

export function computeEngagementOlapPivot(
  engagementFacts: EngagementFactRecord[],
  rowDim: EngOlapRowDim,
  measure: EngOlapMeasure,
  orgFilter = "all",
): OlapPivotResult {
  const filtered = engagementFacts.filter(
    (e) => orgFilter === "all" || e.orgSlug === orgFilter,
  );

  return buildPivotResult(
    filtered,
    (e) =>
      rowDim === "organization"
        ? e.orgSlug === "anime"
          ? "Anime"
          : "Manga & Light Novel"
        : e.titleName,
    (e) => (e.orgSlug === "anime" ? "Anime" : "Manga & LN"),
    (e) => ({
      primary:
        measure === "episodes_chapters"
          ? e.episodeOrChapterCount
          : measure === "follows_favorites"
            ? e.followsOrFavorites
            : measure === "views"
              ? e.viewsCount
              : e.rating,
      secondary: 1,
      count: measure === "avg_rating" && e.rating <= 0 ? 0 : 1,
    }),
    measure === "avg_rating",
  );
}

export function summarizeGalaxyFacts(
  transactions: UnifiedTransaction[],
  engagementFacts: EngagementFactRecord[],
  subscriptionFacts: SubscriptionFactRecord[],
) {
  let storeSalesRevUsd = 0;
  let animeApprovedPayUsd = 0;
  let cancelledCount = 0;
  let cancelledValueUsd = 0;
  let pendingOrdersCount = 0;
  let pendingAnimePaymentsCount = 0;
  let costedRevenueUsd = 0;
  let costedCostUsd = 0;

  for (const tx of transactions) {
    if (tx.orgSlug === "anime") {
      if (tx.paymentStatus === "pending") {
        pendingAnimePaymentsCount += 1;
      } else if (isRealizedTransaction(tx)) {
        animeApprovedPayUsd += tx.totalAmountUsd;
      } else {
        cancelledCount += 1;
        cancelledValueUsd += tx.totalAmountUsd;
      }
      continue;
    }

    if (!isRealizedTransaction(tx)) {
      cancelledCount += 1;
      cancelledValueUsd += tx.totalAmountUsd;
      continue;
    }

    if (tx.txStatus === "processing" || tx.paymentStatus === "pending") {
      pendingOrdersCount += 1;
    }
    storeSalesRevUsd += tx.totalAmountUsd;

    if (tx.unitCostUsd !== undefined && tx.unitCostUsd > 0 && tx.totalAmountUsd > 0) {
      costedRevenueUsd += tx.totalAmountUsd;
      costedCostUsd += tx.unitCostUsd * tx.quantity;
    }
  }

  const subMrrUsd = subscriptionFacts.reduce((s, f) => s + f.mrrUsd, 0);
  const totalViews = engagementFacts.reduce((s, e) => s + e.viewsCount, 0);
  const totalFollowsAndFavorites = engagementFacts.reduce(
    (s, e) => s + e.followsOrFavorites,
    0,
  );
  const totalEpisodesOrChapters = engagementFacts.reduce(
    (s, e) => s + e.episodeOrChapterCount,
    0,
  );
  const rated = engagementFacts.filter((e) => e.rating > 0);
  const avgRating =
    rated.length > 0
      ? rated.reduce((s, e) => s + e.rating, 0) / rated.length
      : 0;
  const activeSubs = subscriptionFacts.reduce((s, f) => s + f.activeCount, 0);
  const paidActiveSubs = subscriptionFacts
    .filter((f) => f.subscriptionType.toLowerCase() !== "free")
    .reduce((s, f) => s + f.activeCount, 0);
  const expiringSoonSubs = subscriptionFacts.reduce(
    (s, f) => s + (f.expiringSoonCount ?? 0),
    0,
  );
  const grossMarginPct =
    costedRevenueUsd > 0
      ? Number(
          (((costedRevenueUsd - costedCostUsd) / costedRevenueUsd) * 100).toFixed(1),
        )
      : null;

  return {
    salesRevUsd: Number(storeSalesRevUsd.toFixed(2)),
    storeSalesRevUsd: Number(storeSalesRevUsd.toFixed(2)),
    animeApprovedPayUsd: Number(animeApprovedPayUsd.toFixed(2)),
    subMrrUsd: Number(subMrrUsd.toFixed(2)),
    combinedRevenueUsd: Number((storeSalesRevUsd + subMrrUsd).toFixed(2)),
    cancelledCount,
    cancelledValueUsd: Number(cancelledValueUsd.toFixed(2)),
    pendingOrdersCount,
    pendingAnimePaymentsCount,
    grossMarginPct,
    totalViews,
    totalFollowsAndFavorites,
    totalEpisodesOrChapters,
    avgRating: Number(avgRating.toFixed(2)),
    activeSubs,
    paidActiveSubs,
    expiringSoonSubs,
  };
}
