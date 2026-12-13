import {
  EngagementFactRecord,
  SubscriptionFactRecord,
  UnifiedProduct,
  UnifiedTransaction,
} from "@/lib/types";

export type OlapRowDim =
  | "organization"
  | "series"
  | "category"
  | "year"
  | "quarter"
  | "month"
  | "payment_method";

export type OlapColDim = "none" | "organization" | "quarter" | "month";

export type OlapMeasure =
  | "revenue_usd"
  | "units_sold"
  | "tx_count"
  | "avg_order_usd";

export interface OlapFilter {
  orgSlug?: string;
  year?: string;
  quarter?: string;
  series?: string;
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

function getDimValue(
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
    case "year":
      return year;
    case "quarter":
      return quarter;
    case "month":
      return month;
    case "payment_method":
      return tx.paymentMethod || "Card";
    default:
      return "All";
  }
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

  const filtered = transactions.filter((tx) => {
    if (
      filters.orgSlug &&
      filters.orgSlug !== "all" &&
      tx.orgSlug !== filters.orgSlug
    ) {
      return false;
    }
    const d = new Date(tx.txDate);
    const y = String(d.getUTCFullYear());
    const q = `Q${Math.ceil((d.getUTCMonth() + 1) / 3)}`;
    if (filters.year && filters.year !== "all" && y !== filters.year) {
      return false;
    }
    if (filters.quarter && filters.quarter !== "all" && q !== filters.quarter) {
      return false;
    }
    if (
      filters.series &&
      filters.series !== "all" &&
      tx.titleName !== filters.series
    ) {
      return false;
    }
    return true;
  });

  const sumMap: Record<
    string,
    Record<string, { rev: number; qty: number; cnt: number }>
  > = {};
  const rowSet = new Set<string>();
  const colSet = new Set<string>();

  for (const tx of filtered) {
    const rKey = getDimValue(tx, productByName, rowDim);
    const cKey = getDimValue(tx, productByName, colDim);
    rowSet.add(rKey);
    colSet.add(cKey);
    sumMap[rKey] ??= {};
    sumMap[rKey][cKey] ??= { rev: 0, qty: 0, cnt: 0 };
    sumMap[rKey][cKey].rev += tx.totalAmountUsd;
    sumMap[rKey][cKey].qty += tx.quantity;
    sumMap[rKey][cKey].cnt += 1;
  }

  const rows = Array.from(rowSet).sort();
  const cols = Array.from(colSet).sort();

  const pickVal = (
    cell: { rev: number; qty: number; cnt: number } | undefined,
  ) => {
    if (!cell) return 0;
    if (measure === "revenue_usd") return Number(cell.rev.toFixed(2));
    if (measure === "units_sold") return cell.qty;
    if (measure === "tx_count") return cell.cnt;
    return cell.cnt > 0 ? Number((cell.rev / cell.cnt).toFixed(2)) : 0;
  };

  const matrix: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  let grandRev = 0;
  let grandQty = 0;
  let grandCnt = 0;

  for (const c of cols) colTotals[c] = 0;

  for (const r of rows) {
    matrix[r] = {};
    let rRev = 0;
    let rQty = 0;
    let rCnt = 0;
    for (const c of cols) {
      const cell = sumMap[r]?.[c];
      const val = pickVal(cell);
      matrix[r][c] = val;
      if (cell) {
        rRev += cell.rev;
        rQty += cell.qty;
        rCnt += cell.cnt;
        grandRev += cell.rev;
        grandQty += cell.qty;
        grandCnt += cell.cnt;
        colTotals[c] = Number((colTotals[c] + val).toFixed(2));
      }
    }
    rowTotals[r] = pickVal({ rev: rRev, qty: rQty, cnt: rCnt });
  }

  if (measure === "avg_order_usd") {
    for (const c of cols) {
      let cRev = 0;
      let cCnt = 0;
      for (const r of rows) {
        const cell = sumMap[r]?.[c];
        if (cell) {
          cRev += cell.rev;
          cCnt += cell.cnt;
        }
      }
      colTotals[c] = cCnt > 0 ? Number((cRev / cCnt).toFixed(2)) : 0;
    }
  }

  const grandTotal = pickVal({ rev: grandRev, qty: grandQty, cnt: grandCnt });

  return {
    rows,
    cols,
    matrix,
    rowTotals,
    colTotals,
    grandTotal,
    cellCount: filtered.length,
  };
}

export function summarizeGalaxyFacts(
  transactions: UnifiedTransaction[],
  engagementFacts: EngagementFactRecord[],
  subscriptionFacts: SubscriptionFactRecord[],
) {
  const salesRevUsd = transactions.reduce((s, t) => s + t.totalAmountUsd, 0);
  const subMrrUsd = subscriptionFacts.reduce((s, f) => s + f.mrrUsd, 0);
  const totalViews = engagementFacts.reduce((s, e) => s + e.viewsCount, 0);
  const totalEpisodesOrChapters = engagementFacts.reduce(
    (s, e) => s + e.episodeOrChapterCount,
    0,
  );
  const rated = engagementFacts.filter((e) => e.rating > 0);
  const avgRating =
    rated.length > 0
      ? rated.reduce((s, e) => s + e.rating, 0) / rated.length
      : 0;
  const activeSubs =
    subscriptionFacts.length > 0
      ? subscriptionFacts[subscriptionFacts.length - 1].activeCount
      : 0;

  return {
    salesRevUsd: Number(salesRevUsd.toFixed(2)),
    subMrrUsd: Number(subMrrUsd.toFixed(2)),
    combinedRevenueUsd: Number((salesRevUsd + subMrrUsd).toFixed(2)),
    totalViews,
    totalEpisodesOrChapters,
    avgRating: Number(avgRating.toFixed(2)),
    activeSubs,
  };
}
