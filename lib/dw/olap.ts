import {
  EngagementFactRecord,
  OperatingExpenseRecord,
  ReturnRefundRecord,
  ShipmentRecord,
  SubscriptionFactRecord,
  UnifiedCustomer,
  UnifiedProduct,
  UnifiedTransaction,
} from "@/lib/types";

export type TimeframeKey = "all" | "30d" | "90d" | "ytd";

export type OlapRowDim =
  | "organization"
  | "series"
  | "category"
  | "edition_size"
  | "customer"
  | "product"
  | "year"
  | "quarter"
  | "month"
  | "payment_method"
  | "tx_status"
  | "signup_year"
  | "signup_month"
  | "rfm_segment";

export type OlapColDim =
  | "none"
  | "organization"
  | "year"
  | "quarter"
  | "month"
  | "series"
  | "category"
  | "edition_size"
  | "signup_year"
  | "signup_month"
  | "rfm_segment";

export type OlapMeasure =
  | "revenue_usd"
  | "cost_usd"
  | "gross_profit_usd"
  | "units_sold"
  | "tx_count"
  | "avg_order_usd";

export type SubOlapRowDim =
  | "plan"
  | "status"
  | "start_year"
  | "start_quarter"
  | "start_month"
  | "expiry_month"
  | "signup_month"
  | "payment_status"
  | "payment_method"
  | "year"
  | "quarter"
  | "month";
export type SubOlapColDim =
  | "none"
  | "plan"
  | "status"
  | "start_year"
  | "start_month"
  | "expiry_month"
  | "signup_month"
  | "payment_status"
  | "payment_method"
  | "year"
  | "month";
export type SubOlapMeasure =
  | "active_subs"
  | "total_subs"
  | "mrr_usd"
  | "expiring_soon"
  | "payment_amount_usd"
  | "request_count";

export interface SubOlapFilter {
  plan?: string;
  status?: string;
  startYear?: string;
  startMonth?: string;
  expiryMonth?: string;
  payStatus?: string;
  payMethod?: string;
  sortBy?: "value_desc" | "alpha";
}

export type CustOlapRowDim =
  | "signup_month"
  | "signup_quarter"
  | "signup_year"
  | "organization"
  | "rfm_segment"
  | "account_type"
  | "order_activity";

export type CustOlapColDim =
  | "none"
  | "organization"
  | "rfm_segment"
  | "order_activity"
  | "signup_year"
  | "account_type";

export type CustOlapMeasure =
  | "customer_count"
  | "total_spent_usd"
  | "total_orders"
  | "avg_spent_usd";

export interface CustOlapFilter {
  orgSlug?: string;
  rfmSegment?: string;
  signupYear?: string;
  signupMonth?: string;
  orderActivity?: "all" | "buyers" | "registered_only";
  search?: string;
  sortBy?: "value_desc" | "alpha";
}

export type EngOlapRowDim =
  | "organization"
  | "series"
  | "genre_category"
  | "release_year"
  | "featured";
export type EngOlapColDim =
  | "none"
  | "organization"
  | "genre_category"
  | "featured";
export type EngOlapMeasure = "episodes_chapters" | "follows_favorites" | "views" | "avg_rating";

export type OpsOlapDataset = "expenses" | "returns" | "shipments";
export type OpsOlapRowDim =
  | "category"
  | "reason"
  | "carrier"
  | "status"
  | "organization"
  | "year"
  | "quarter"
  | "month";
export type OpsOlapColDim =
  | "none"
  | "year"
  | "month"
  | "organization"
  | "status"
  | "category";
export type OpsOlapMeasure =
  | "amount_usd"
  | "record_count"
  | "avg_wait_days"
  | "avg_transit_days";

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

export function buildCustomerLookup(
  customers?: UnifiedCustomer[],
): Map<string, UnifiedCustomer> {
  const map = new Map<string, UnifiedCustomer>();
  if (!customers) return map;
  for (const c of customers) {
    if (c.id) map.set(c.id, c);
    const email = (c.email || "").toLowerCase().trim();
    if (
      email &&
      !email.endsWith(".loxada.com") &&
      !email.endsWith(".invalid")
    ) {
      map.set(`email:${email}`, c);
    }
  }
  return map;
}

export function resolveCustomerForTx(
  tx: UnifiedTransaction,
  customerById?: Map<string, UnifiedCustomer>,
): UnifiedCustomer | undefined {
  if (!customerById || customerById.size === 0) return undefined;
  const direct = tx.customerId ? customerById.get(tx.customerId) : undefined;
  if (direct) return direct;
  const email = (tx.customerEmail || "").toLowerCase().trim();
  return email ? customerById.get(`email:${email}`) : undefined;
}

export function getOlapDimValue(
  tx: UnifiedTransaction,
  productByName: Map<string, UnifiedProduct>,
  dim: OlapRowDim | OlapColDim,
  customerById?: Map<string, UnifiedCustomer>,
): string {
  if (dim === "none") return "All";
  const d = new Date(tx.txDate);
  const year = String(d.getUTCFullYear());
  const monthNum = d.getUTCMonth() + 1;
  const quarter = `${year} Q${Math.ceil(monthNum / 3)}`;
  const month = `${year}-${String(monthNum).padStart(2, "0")}`;
  const cust = resolveCustomerForTx(tx, customerById);

  switch (dim) {
    case "organization":
      return tx.orgName;
    case "series":
      return tx.orgSlug === "anime"
        ? "Anime Streaming Plans"
        : tx.titleName || "Original IP";
    case "category": {
      if (tx.orgSlug === "anime") return "Streaming Subscriptions";
      const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "");
      return productByName.get(cleanName)?.category || "General";
    }
    case "edition_size": {
      if (tx.orgSlug === "anime") return "Streaming Plan";
      if (tx.editionOrSize) return tx.editionOrSize;
      const paren = tx.productName.match(/\(([^)]+)\)\s*$/);
      if (paren?.[1]) return paren[1];
      const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "");
      return productByName.get(cleanName)?.formatOrSize || "Standard";
    }
    case "customer": {
      const name = cust?.name || tx.customerName || tx.customerId || "Guest Customer";
      const email = cust?.email || tx.customerEmail;
      return email && !email.endsWith(".loxada.com") && !email.endsWith(".invalid")
        ? `${name} (${email})`
        : name;
    }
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
    case "signup_year": {
      const iso = cust?.createdAt ?? "";
      return /^\d{4}/.test(iso) ? iso.slice(0, 4) : "Unknown Signup Date";
    }
    case "signup_month": {
      const iso = cust?.createdAt ?? "";
      return /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : "Unknown Signup Month";
    }
    case "rfm_segment":
      return cust?.rfmSegment || "Unclassified";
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
    if (!filters.includeCancelled) {
      if (!isRealizedTransaction(tx)) return false;
      // Pending Anime GCash payment receipts await verification and are not realized revenue yet
      if (tx.orgSlug === "anime" && tx.paymentStatus === "pending") return false;
    }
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
      (tx.orgSlug === "anime"
        ? filters.series !== "Anime Streaming Plans"
        : tx.titleName !== filters.series)
    ) {
      return false;
    }
    if (filters.category && filters.category !== "all") {
      const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "");
      const cat =
        tx.orgSlug === "anime"
          ? "Streaming Subscriptions"
          : productByName.get(cleanName)?.category || "General";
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

export interface NormalizedOlapQuery {
  rowDim: OlapRowDim;
  colDim: OlapColDim;
  measure: OlapMeasure;
  filters: OlapFilter;
  warnings: string[];
}

const RETAIL_ONLY_MEASURES = new Set<OlapMeasure>([
  "units_sold",
  "cost_usd",
  "gross_profit_usd",
]);

export function validateAndNormalizeOlapQuery(
  rowDim: OlapRowDim,
  colDim: OlapColDim,
  filters: OlapFilter,
  measure: OlapMeasure = "revenue_usd",
): NormalizedOlapQuery {
  const warnings: string[] = [];
  let nextRowDim: OlapRowDim = rowDim;
  let nextColDim: OlapColDim = colDim;
  let nextMeasure: OlapMeasure = measure;
  const nextFilters: OlapFilter = { ...filters };

  // 0. Guard incompatible retail-only measures vs Anime streaming subscriptions
  if (RETAIL_ONLY_MEASURES.has(nextMeasure)) {
    if (nextFilters.orgSlug === "anime") {
      nextMeasure = "revenue_usd";
      warnings.push(
        "Anime Streaming has no physical units sold or retail COGS — switched Measure to Total Spending / Revenue.",
      );
    } else if (!nextFilters.excludeAnime) {
      nextFilters.excludeAnime = true;
      warnings.push(
        "Excluded Anime Streaming automatically because Units Sold, Item Cost (COGS), and Gross Profit apply only to Manga & Merchandise.",
      );
    }
  }

  // 0b. Guard retail-only catalog dimensions when sliced explicitly to Anime
  if (nextFilters.orgSlug === "anime") {
    if (
      nextRowDim === "series" ||
      nextRowDim === "category" ||
      nextRowDim === "edition_size"
    ) {
      nextRowDim = "product";
      warnings.push(
        "Anime tracks Subscription Plans rather than retail IP series, product categories, or print/size variants — switched Rows to Product / Plan.",
      );
    }
    if (
      nextColDim === "series" ||
      nextColDim === "category" ||
      nextColDim === "edition_size"
    ) {
      nextColDim = "none";
      warnings.push(
        "Collapsed Series/Category/Edition-Size columns because Anime uses Subscription Plans rather than retail SKUs.",
      );
    }
    if (
      (nextFilters.series && nextFilters.series !== "all") ||
      (nextFilters.category && nextFilters.category !== "all")
    ) {
      nextFilters.series = "all";
      nextFilters.category = "all";
      warnings.push(
        "Cleared retail Series/Category filters because Business Unit is set to Anime.",
      );
    }
  }

  // 1. Prevent degenerate Row x Col identity tables
  if (nextColDim !== "none" && (nextRowDim as string) === (nextColDim as string)) {
    nextColDim = "none";
    warnings.push(
      "Rows and Columns cannot use the same field — switched Compare Across to Summary Only.",
    );
  }

  // 1b. Prevent redundant Business Unit columns when sliced to a single Business Unit
  if (
    nextFilters.orgSlug &&
    nextFilters.orgSlug !== "all" &&
    nextColDim === "organization"
  ) {
    nextColDim = "none";
    warnings.push(
      "Collapsed Business Unit columns because the slice is already locked to one Business Unit.",
    );
  }

  // 1c. Prevent redundant calendar hierarchy cross-tabs (Year x Quarter, Month x Year, etc.)
  const timeDims = new Set(["year", "quarter", "month"]);
  if (
    nextColDim !== "none" &&
    timeDims.has(nextRowDim) &&
    timeDims.has(nextColDim)
  ) {
    nextColDim = "none";
    warnings.push(
      "Rows and Columns cannot both be calendar periods (causes a sparse diagonal table) — switched Columns to Summary Only. Try Business Unit or Series instead.",
    );
  }

  // 1d. Prevent redundant signup cohort hierarchy cross-tabs (Signup Year x Signup Month)
  const signupTimeDims = new Set(["signup_year", "signup_month"]);
  if (
    nextColDim !== "none" &&
    signupTimeDims.has(nextRowDim) &&
    signupTimeDims.has(nextColDim)
  ) {
    nextColDim = "none";
    warnings.push(
      "Rows and Columns cannot both be customer signup periods — switched Columns to Summary Only.",
    );
  }

  // 2. Prevent redundant calendar nesting (e.g., Quarter x Year or Month x Quarter when Month slice is locked)
  if (nextFilters.month && nextFilters.month !== "all") {
    const [mYear, mMonthRaw] = nextFilters.month.split("-");
    const mNum = Number(mMonthRaw);
    const mQuarter = Number.isFinite(mNum) ? `Q${Math.ceil(mNum / 3)}` : null;

    if (nextFilters.timeframe && nextFilters.timeframe !== "all") {
      nextFilters.timeframe = "all";
      warnings.push(
        `Exact Month (${nextFilters.month}) overrides Rolling Window — switched window to All Time.`,
      );
    }
    if (nextFilters.year && nextFilters.year !== "all" && nextFilters.year !== mYear) {
      nextFilters.year = mYear;
      warnings.push(`Synced Year filter to ${mYear} to match ${nextFilters.month}.`);
    }
    if (
      nextFilters.quarter &&
      nextFilters.quarter !== "all" &&
      mQuarter &&
      nextFilters.quarter !== mQuarter
    ) {
      nextFilters.quarter = mQuarter;
      warnings.push(
        `Synced Quarter filter to ${mQuarter} to match ${nextFilters.month}.`,
      );
    }
    if (nextColDim === "month" || nextColDim === "quarter" || nextColDim === "year") {
      nextColDim = "none";
      warnings.push(
        `Collapsed single-period columns (${nextFilters.month}) into Summary Only.`,
      );
    }
  } else if (nextFilters.timeframe && nextFilters.timeframe !== "all") {
    if (
      (nextFilters.year && nextFilters.year !== "all") ||
      (nextFilters.quarter && nextFilters.quarter !== "all")
    ) {
      nextFilters.year = "all";
      nextFilters.quarter = "all";
      warnings.push(
        "Cleared calendar Year/Quarter filters because a Rolling Window is active.",
      );
    }
  }

  // 3. Auto-include cancelled/failed orders when grouping explicitly by Order Status
  if (nextRowDim === "tx_status" && !nextFilters.includeCancelled) {
    nextFilters.includeCancelled = true;
    warnings.push(
      "Included cancelled, pending, and failed orders/payments automatically so Order Status counts remain complete.",
    );
  }

  return {
    rowDim: nextRowDim,
    colDim: nextColDim,
    measure: nextMeasure,
    filters: nextFilters,
    warnings,
  };
}

export function computeOlapPivot(
  transactions: UnifiedTransaction[],
  products: UnifiedProduct[],
  rowDim: OlapRowDim,
  colDim: OlapColDim,
  measure: OlapMeasure,
  filters: OlapFilter,
  customers?: UnifiedCustomer[],
): OlapPivotResult {
  const productByName = new Map<string, UnifiedProduct>();
  for (const p of products) {
    productByName.set(p.name, p);
  }
  const customerById = buildCustomerLookup(customers);

  const guarded = validateAndNormalizeOlapQuery(
    rowDim,
    colDim,
    filters,
    measure,
  );
  const filtered = filterOlapTransactions(
    transactions,
    products,
    guarded.filters,
  );

  return buildPivotResult(
    filtered,
    (tx) => getOlapDimValue(tx, productByName, guarded.rowDim, customerById),
    (tx) => getOlapDimValue(tx, productByName, guarded.colDim, customerById),
    (tx) => {
      const totalCost = (tx.unitCostUsd ?? 0) * tx.quantity;
      const primary =
        guarded.measure === "units_sold"
          ? tx.quantity
          : guarded.measure === "tx_count"
            ? 1
            : guarded.measure === "cost_usd"
              ? totalCost
              : guarded.measure === "gross_profit_usd"
                ? tx.totalAmountUsd - totalCost
                : tx.totalAmountUsd;
      return {
        primary,
        secondary: tx.quantity,
        count: 1,
      };
    },
    guarded.measure === "avg_order_usd",
    guarded.filters.sortBy ?? "value_desc",
  );
}

const CUST_ORG_LABELS: Record<string, string> = {
  manga: "Manga & Light Novel",
  anime: "Anime",
  merchandise: "Merchandise (LOXADA ACM)",
};

export function getCustDimValue(
  cust: UnifiedCustomer,
  dim: CustOlapRowDim | CustOlapColDim,
): string {
  if (dim === "none") return "All Customers";
  const iso = cust.createdAt ?? "";
  const hasDate = /^\d{4}-\d{2}/.test(iso);
  const year = hasDate ? iso.slice(0, 4) : "Unknown";
  const monthNum = hasDate ? Number(iso.slice(5, 7)) : 0;
  const quarter =
    hasDate && monthNum > 0
      ? `${year} Q${Math.ceil(monthNum / 3)}`
      : "Unknown";
  const month = hasDate ? iso.slice(0, 7) : "Unknown";

  switch (dim) {
    case "organization":
      return CUST_ORG_LABELS[cust.primaryOrgSlug] || cust.primaryOrgSlug;
    case "signup_year":
      return year;
    case "signup_quarter":
      return quarter;
    case "signup_month":
      return month;
    case "rfm_segment":
      return cust.rfmSegment;
    case "account_type":
      return cust.accountType || "customer";
    case "order_activity":
      return cust.totalOrders > 0
        ? "Buyers (>=1 order)"
        : "Registered Only (0 orders)";
    default:
      return "All";
  }
}

export function filterOlapCustomers(
  customers: UnifiedCustomer[],
  filters: CustOlapFilter,
): UnifiedCustomer[] {
  const qSearch = (filters.search || "").toLowerCase().trim();
  return customers.filter((c) => {
    if (
      filters.orgSlug &&
      filters.orgSlug !== "all" &&
      c.primaryOrgSlug !== filters.orgSlug
    ) {
      return false;
    }
    if (
      filters.rfmSegment &&
      filters.rfmSegment !== "all" &&
      c.rfmSegment !== filters.rfmSegment
    ) {
      return false;
    }
    if (filters.orderActivity === "buyers" && c.totalOrders <= 0) {
      return false;
    }
    if (filters.orderActivity === "registered_only" && c.totalOrders > 0) {
      return false;
    }
    const iso = c.createdAt ?? "";
    const y = /^\d{4}/.test(iso) ? iso.slice(0, 4) : "Unknown";
    const ym = /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : "Unknown";
    if (filters.signupYear && filters.signupYear !== "all" && y !== filters.signupYear) {
      return false;
    }
    if (filters.signupMonth && filters.signupMonth !== "all" && ym !== filters.signupMonth) {
      return false;
    }
    if (qSearch) {
      const hit =
        c.name.toLowerCase().includes(qSearch) ||
        c.email.toLowerCase().includes(qSearch) ||
        c.accountType.toLowerCase().includes(qSearch) ||
        c.rfmSegment.toLowerCase().includes(qSearch);
      if (!hit) return false;
    }
    return true;
  });
}

export interface NormalizedCustOlapQuery {
  colDim: CustOlapColDim;
  filters: CustOlapFilter;
  warnings: string[];
}

export function validateAndNormalizeCustOlapQuery(
  rowDim: CustOlapRowDim,
  colDim: CustOlapColDim,
  filters: CustOlapFilter,
): NormalizedCustOlapQuery {
  const warnings: string[] = [];
  let nextColDim = colDim;
  const nextFilters: CustOlapFilter = { ...filters };

  if (nextColDim !== "none" && (rowDim as string) === (nextColDim as string)) {
    nextColDim = "none";
    warnings.push(
      "Rows and Columns cannot use the same field — switched Compare Across to Summary Only.",
    );
  }

  const signupDims = new Set(["signup_year", "signup_quarter", "signup_month"]);
  if (
    nextColDim !== "none" &&
    signupDims.has(rowDim) &&
    signupDims.has(nextColDim)
  ) {
    nextColDim = "none";
    warnings.push(
      "Rows and Columns cannot both be signup periods — switched Columns to Summary Only.",
    );
  }

  if (
    nextFilters.orgSlug &&
    nextFilters.orgSlug !== "all" &&
    nextColDim === "organization"
  ) {
    nextColDim = "none";
    warnings.push(
      "Collapsed Business Unit columns because the slice is already locked to one Business Unit.",
    );
  }

  if (
    nextFilters.rfmSegment &&
    nextFilters.rfmSegment !== "all" &&
    nextColDim === "rfm_segment"
  ) {
    nextColDim = "none";
    warnings.push(
      "Collapsed RFM Segment columns because the slice is already locked to one segment.",
    );
  }

  if (
    nextFilters.orderActivity &&
    nextFilters.orderActivity !== "all" &&
    nextColDim === "order_activity"
  ) {
    nextColDim = "none";
    warnings.push(
      "Collapsed Order Activity columns because the slice is already locked to one group.",
    );
  }

  if (
    nextFilters.signupMonth &&
    nextFilters.signupMonth !== "all" &&
    nextColDim === "signup_year"
  ) {
    nextColDim = "none";
    warnings.push(
      `Collapsed Signup Year columns because exact signup month (${nextFilters.signupMonth}) is selected.`,
    );
  }

  return { colDim: nextColDim, filters: nextFilters, warnings };
}

export function computeCustomerOlapPivot(
  customers: UnifiedCustomer[],
  rowDim: CustOlapRowDim,
  colDim: CustOlapColDim,
  measure: CustOlapMeasure,
  filters: CustOlapFilter,
): OlapPivotResult {
  const guarded = validateAndNormalizeCustOlapQuery(rowDim, colDim, filters);
  const filtered = filterOlapCustomers(customers, guarded.filters);
  return buildPivotResult(
    filtered,
    (c) => getCustDimValue(c, rowDim),
    (c) => getCustDimValue(c, guarded.colDim),
    (c) => ({
      primary:
        measure === "customer_count"
          ? 1
          : measure === "total_orders"
            ? c.totalOrders
            : c.totalSpentUsd,
      secondary: c.totalOrders,
      count: 1,
    }),
    measure === "avg_spent_usd",
    guarded.filters.sortBy ?? "alpha",
  );
}

export interface NormalizedSubOlapQuery {
  rowDim: SubOlapRowDim;
  colDim: SubOlapColDim;
  measure: SubOlapMeasure;
  filters: SubOlapFilter;
  warnings: string[];
}

const PLAN_ONLY_DIMS = new Set<string>([
  "status",
  "start_year",
  "start_quarter",
  "start_month",
  "expiry_month",
]);
const PAYMENT_ONLY_DIMS = new Set<string>([
  "payment_status",
  "payment_method",
  "year",
  "quarter",
  "month",
]);

export function validateAndNormalizeSubOlapQuery(
  mode: "plans" | "payments",
  rowDim: SubOlapRowDim,
  colDim: SubOlapColDim,
  measure: SubOlapMeasure,
  filters: SubOlapFilter = {},
): NormalizedSubOlapQuery {
  const warnings: string[] = [];
  let nextRow = rowDim;
  let nextCol = colDim;
  let nextMeasure = measure;
  const nextFilters: SubOlapFilter = { ...filters };

  if (mode === "plans") {
    if (PAYMENT_ONLY_DIMS.has(nextRow)) {
      nextRow = "start_month";
      warnings.push(
        "Subscription Plans cannot group by GCash payment status/method — switched Rows to Subscription Start Month.",
      );
    }
    if (PAYMENT_ONLY_DIMS.has(nextCol)) {
      nextCol = "status";
      warnings.push(
        "Subscription Plans cannot compare by payment method/status — switched Columns to Subscription Status.",
      );
    }
    if (nextMeasure === "payment_amount_usd" || nextMeasure === "request_count") {
      nextMeasure = "active_subs";
      warnings.push(
        "Payment Request measures apply only to GCash Payment Requests — switched Measure to Active Subscribers.",
      );
    }
  } else {
    if (PLAN_ONLY_DIMS.has(nextRow)) {
      nextRow = "month";
      warnings.push(
        "Payment Requests cannot group by Subscription Expiry/Status — switched Rows to Payment Month.",
      );
    }
    if (PLAN_ONLY_DIMS.has(nextCol)) {
      nextCol = "payment_status";
      warnings.push(
        "Payment Requests cannot compare by Subscription Expiry/Status — switched Columns to Approval Status.",
      );
    }
    if (
      nextMeasure === "active_subs" ||
      nextMeasure === "total_subs" ||
      nextMeasure === "mrr_usd" ||
      nextMeasure === "expiring_soon"
    ) {
      nextMeasure = "payment_amount_usd";
      warnings.push(
        "Subscriber MRR measures apply only to Active & Historical Subscriptions — switched Measure to Payment Amount.",
      );
    }
  }

  if (nextCol !== "none" && (nextRow as string) === (nextCol as string)) {
    nextCol = "none";
    warnings.push(
      "Rows and Columns cannot use the same field — switched Compare Across to Summary Only.",
    );
  }

  const subStartTimes = new Set(["start_year", "start_quarter", "start_month"]);
  const payTimes = new Set(["year", "quarter", "month"]);
  if (
    nextCol !== "none" &&
    ((subStartTimes.has(nextRow) && subStartTimes.has(nextCol)) ||
      (payTimes.has(nextRow) && payTimes.has(nextCol)))
  ) {
    nextCol = "none";
    warnings.push(
      "Rows and Columns cannot both be calendar periods (causes a sparse diagonal table) — switched Columns to Summary Only.",
    );
  }

  if (nextFilters.plan && nextFilters.plan !== "all" && nextCol === "plan") {
    nextCol = "none";
    warnings.push("Collapsed Plan columns because a single Plan tier is selected.");
  }
  if (nextFilters.status && nextFilters.status !== "all" && nextCol === "status") {
    nextCol = "none";
    warnings.push("Collapsed Status columns because a single Subscription Status is selected.");
  }
  if (
    nextFilters.startMonth &&
    nextFilters.startMonth !== "all" &&
    (nextCol === "start_month" || nextCol === "start_year")
  ) {
    nextCol = "none";
    warnings.push(`Collapsed start period columns to match ${nextFilters.startMonth}.`);
  }
  if (
    nextFilters.payStatus &&
    nextFilters.payStatus !== "all" &&
    nextCol === "payment_status"
  ) {
    nextCol = "none";
    warnings.push("Collapsed Approval Status columns because a single status is selected.");
  }
  if (
    nextFilters.payMethod &&
    nextFilters.payMethod !== "all" &&
    nextCol === "payment_method"
  ) {
    nextCol = "none";
    warnings.push("Collapsed Payment Method columns because a single method is selected.");
  }

  return {
    rowDim: nextRow,
    colDim: nextCol,
    measure: nextMeasure,
    filters: nextFilters,
    warnings,
  };
}

export function getSubFactDimValue(
  sub: SubscriptionFactRecord,
  dim: SubOlapRowDim | SubOlapColDim,
  customerById?: Map<string, UnifiedCustomer>,
): string {
  if (dim === "none") return "All Subscriptions";
  const startIso = sub.startedAt || "";
  const hasStart = /^\d{4}-\d{2}/.test(startIso);
  const startYear = hasStart ? startIso.slice(0, 4) : "Unknown";
  const startMonNum = hasStart ? Number(startIso.slice(5, 7)) : 0;
  const startQuarter =
    hasStart && startMonNum > 0
      ? `${startYear} Q${Math.ceil(startMonNum / 3)}`
      : "Unknown";
  const startMonth = hasStart ? startIso.slice(0, 7) : "Unknown";

  switch (dim) {
    case "plan":
      return (sub.subscriptionType || "free").toUpperCase();
    case "status":
      return (sub.status || (sub.activeCount > 0 ? "active" : "inactive")).toUpperCase();
    case "start_year":
      return startYear;
    case "start_quarter":
      return startQuarter;
    case "start_month":
      return startMonth;
    case "expiry_month": {
      const exp = sub.expiresAt ?? "";
      return /^\d{4}-\d{2}/.test(exp) ? exp.slice(0, 7) : "No Expiry (Free / Lifetime)";
    }
    case "signup_month": {
      const iso = customerById?.get(sub.userId)?.createdAt ?? "";
      return /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : "Unknown Signup";
    }
    default:
      return (sub.subscriptionType || "free").toUpperCase();
  }
}

export function filterOlapSubscriptionFacts(
  subscriptionFacts: SubscriptionFactRecord[],
  filters: SubOlapFilter = {},
): SubscriptionFactRecord[] {
  return subscriptionFacts.filter((s) => {
    if (
      filters.plan &&
      filters.plan !== "all" &&
      s.subscriptionType.toLowerCase() !== filters.plan.toLowerCase()
    ) {
      return false;
    }
    const status = (s.status || (s.activeCount > 0 ? "active" : "inactive")).toLowerCase();
    if (filters.status && filters.status !== "all" && status !== filters.status.toLowerCase()) {
      return false;
    }
    const startIso = s.startedAt || "";
    const startYear = /^\d{4}/.test(startIso) ? startIso.slice(0, 4) : "Unknown";
    const startMonth = /^\d{4}-\d{2}/.test(startIso) ? startIso.slice(0, 7) : "Unknown";
    const expMonth = /^\d{4}-\d{2}/.test(s.expiresAt ?? "")
      ? s.expiresAt!.slice(0, 7)
      : "No Expiry";

    if (filters.startYear && filters.startYear !== "all" && startYear !== filters.startYear) {
      return false;
    }
    if (filters.startMonth && filters.startMonth !== "all" && startMonth !== filters.startMonth) {
      return false;
    }
    if (filters.expiryMonth && filters.expiryMonth !== "all" && expMonth !== filters.expiryMonth) {
      return false;
    }
    return true;
  });
}

export function filterOlapAnimePayments(
  transactions: UnifiedTransaction[],
  filters: SubOlapFilter = {},
): UnifiedTransaction[] {
  return transactions.filter((tx) => {
    if (tx.orgSlug !== "anime") return false;
    if (
      filters.plan &&
      filters.plan !== "all" &&
      (tx.titleName || "").toLowerCase() !== filters.plan.toLowerCase()
    ) {
      return false;
    }
    if (
      filters.payStatus &&
      filters.payStatus !== "all" &&
      tx.paymentStatus.toLowerCase() !== filters.payStatus.toLowerCase()
    ) {
      return false;
    }
    if (
      filters.payMethod &&
      filters.payMethod !== "all" &&
      (tx.paymentMethod || "").toLowerCase() !== filters.payMethod.toLowerCase()
    ) {
      return false;
    }
    const ym = tx.txDate.slice(0, 7);
    const y = tx.txDate.slice(0, 4);
    if (filters.startYear && filters.startYear !== "all" && y !== filters.startYear) {
      return false;
    }
    if (filters.startMonth && filters.startMonth !== "all" && ym !== filters.startMonth) {
      return false;
    }
    return true;
  });
}

export function getAnimePaymentDimValue(
  tx: UnifiedTransaction,
  dim: SubOlapRowDim | SubOlapColDim,
  customerById?: Map<string, UnifiedCustomer>,
): string {
  if (dim === "none") return "All Requests";
  if (dim === "plan") return (tx.titleName || "Plan").toUpperCase();
  if (dim === "payment_status") return tx.paymentStatus.toUpperCase();
  if (dim === "payment_method") return tx.paymentMethod || "GCash";
  if (dim === "signup_month") {
    const iso = resolveCustomerForTx(tx, customerById)?.createdAt ?? "";
    return /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : "Unknown Signup";
  }
  const d = new Date(tx.txDate);
  const y = String(d.getUTCFullYear());
  const mNum = d.getUTCMonth() + 1;
  if (dim === "year") return y;
  if (dim === "quarter") return `${y} Q${Math.ceil(mNum / 3)}`;
  return `${y}-${String(mNum).padStart(2, "0")}`;
}

export function computeSubscriptionOlapPivot(
  transactions: UnifiedTransaction[],
  subscriptionFacts: SubscriptionFactRecord[],
  mode: "plans" | "payments",
  rowDim: SubOlapRowDim,
  measure: SubOlapMeasure,
  colDim: SubOlapColDim = "payment_status",
  customers?: UnifiedCustomer[],
  filters: SubOlapFilter = {},
): OlapPivotResult {
  const customerById = buildCustomerLookup(customers);
  const guarded = validateAndNormalizeSubOlapQuery(
    mode,
    rowDim,
    colDim,
    measure,
    filters,
  );

  if (mode === "plans") {
    const filteredSubs = filterOlapSubscriptionFacts(
      subscriptionFacts,
      guarded.filters,
    );
    return buildPivotResult(
      filteredSubs,
      (s) => getSubFactDimValue(s, guarded.rowDim, customerById),
      (s) => getSubFactDimValue(s, guarded.colDim, customerById),
      (s) => ({
        primary:
          guarded.measure === "active_subs"
            ? s.activeCount
            : guarded.measure === "total_subs"
              ? s.subscriptionCount
              : guarded.measure === "expiring_soon"
                ? (s.expiringSoonCount ?? 0)
                : s.mrrUsd,
        secondary: s.subscriptionCount,
        count: 1,
      }),
      false,
      guarded.filters.sortBy ?? "alpha",
    );
  }

  const animeTxs = filterOlapAnimePayments(transactions, guarded.filters);
  return buildPivotResult(
    animeTxs,
    (tx) => getAnimePaymentDimValue(tx, guarded.rowDim, customerById),
    (tx) => getAnimePaymentDimValue(tx, guarded.colDim, customerById),
    (tx) => ({
      primary: guarded.measure === "request_count" ? 1 : tx.totalAmountUsd,
      secondary: 1,
      count: 1,
    }),
    false,
    guarded.filters.sortBy ?? "alpha",
  );
}

export function validateAndNormalizeEngOlapQuery(
  rowDim: EngOlapRowDim,
  colDim: EngOlapColDim,
  orgFilter: string,
): { rowDim: EngOlapRowDim; colDim: EngOlapColDim; warnings: string[] } {
  const warnings: string[] = [];
  let nextRow = rowDim;
  let nextCol = colDim;

  if (orgFilter === "manga" && (nextRow === "release_year" || nextRow === "featured")) {
    nextRow = "genre_category";
    warnings.push(
      "Release Year and Featured flags are Anime catalog attributes — switched Rows to Genre / Category.",
    );
  }
  if (orgFilter === "manga" && nextCol === "featured") {
    nextCol = "none";
    warnings.push(
      "Collapsed Featured columns because Featured tracking is Anime-only.",
    );
  }
  if (orgFilter !== "all" && nextCol === "organization") {
    nextCol = "none";
    warnings.push(
      "Collapsed Business Unit columns because a single division is selected.",
    );
  }
  if (nextCol !== "none" && (nextRow as string) === (nextCol as string)) {
    nextCol = "none";
    warnings.push(
      "Rows and Columns cannot use the same field — switched Compare Across to Summary Only.",
    );
  }
  return { rowDim: nextRow, colDim: nextCol, warnings };
}

export function computeEngagementOlapPivot(
  engagementFacts: EngagementFactRecord[],
  rowDim: EngOlapRowDim,
  measure: EngOlapMeasure,
  orgFilter = "all",
  colDim: EngOlapColDim = "organization",
  products?: UnifiedProduct[],
): OlapPivotResult {
  const prodByOrgSlug = new Map<string, UnifiedProduct>();
  const prodByOrgTitle = new Map<string, UnifiedProduct>();
  if (products) {
    for (const p of products) {
      if (p.orgSlug === "anime" || p.orgSlug === "manga") {
        prodByOrgSlug.set(`${p.orgSlug}:${p.seriesTitle.toLowerCase()}`, p);
        prodByOrgTitle.set(`${p.orgSlug}:${p.name.toLowerCase()}`, p);
      }
    }
  }

  const guarded = validateAndNormalizeEngOlapQuery(rowDim, colDim, orgFilter);
  const filtered = engagementFacts.filter(
    (e) => orgFilter === "all" || e.orgSlug === orgFilter,
  );

  const pickEngDim = (
    e: EngagementFactRecord,
    dim: EngOlapRowDim | EngOlapColDim,
  ): string => {
    if (dim === "none") return "All Titles";
    if (dim === "organization") {
      return e.orgSlug === "anime" ? "Anime" : "Manga & Light Novel";
    }
    if (dim === "series") return e.titleName;
    const prod =
      prodByOrgTitle.get(`${e.orgSlug}:${e.titleName.toLowerCase()}`) ||
      prodByOrgSlug.get(`${e.orgSlug}:${e.titleName.toLowerCase()}`);
    if (dim === "genre_category") {
      return (
        prod?.category ||
        (prod?.raw?.genre ? String(prod.raw.genre) : null) ||
        (e.orgSlug === "anime" ? "Anime Series" : "Manga / LN Series")
      );
    }
    if (dim === "release_year") {
      if (e.orgSlug !== "anime") return "Manga / LN (N/A)";
      const ry = prod?.raw?.release_year;
      return ry ? String(ry) : "Unknown Year";
    }
    if (dim === "featured") {
      if (e.orgSlug !== "anime") return "Manga / LN (N/A)";
      return prod?.raw?.featured ? "Featured Anime" : "Standard Catalog";
    }
    return e.titleName;
  };

  return buildPivotResult(
    filtered,
    (e) => pickEngDim(e, guarded.rowDim),
    (e) => pickEngDim(e, guarded.colDim),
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
    measure === "avg_rating" ? "value_desc" : "value_desc",
  );
}

export function validateAndNormalizeOpsOlapQuery(
  dataset: OpsOlapDataset,
  rowDim: OpsOlapRowDim,
  colDim: OpsOlapColDim,
  measure: OpsOlapMeasure,
): {
  rowDim: OpsOlapRowDim;
  colDim: OpsOlapColDim;
  measure: OpsOlapMeasure;
  warnings: string[];
} {
  const warnings: string[] = [];
  let nextRow = rowDim;
  let nextCol = colDim;
  let nextMeasure = measure;

  if (dataset === "expenses") {
    if (nextRow === "reason" || nextRow === "carrier" || nextRow === "status") {
      nextRow = "category";
      warnings.push(
        "Operating Expenses track Expense Category & Month — switched Rows to Expense Category.",
      );
    }
    if (nextCol === "status") {
      nextCol = "year";
    }
    if (nextMeasure === "avg_wait_days" || nextMeasure === "avg_transit_days") {
      nextMeasure = "amount_usd";
      warnings.push(
        "Delivery wait & transit days apply only to Shipments — switched Measure to Amount.",
      );
    }
  } else if (dataset === "returns") {
    if (nextRow === "category" || nextRow === "carrier") {
      nextRow = "reason";
      warnings.push(
        "Returns & Refunds track Return Reason & Status — switched Rows to Return Reason.",
      );
    }
    if (nextCol === "category") nextCol = "organization";
    if (nextMeasure === "avg_wait_days" || nextMeasure === "avg_transit_days") {
      nextMeasure = "amount_usd";
      warnings.push(
        "Delivery wait & transit days apply only to Shipments — switched Measure to Refund Amount.",
      );
    }
  } else {
    if (nextRow === "category" || nextRow === "reason") {
      nextRow = "carrier";
      warnings.push(
        "Shipments track Carrier & Delivery Status — switched Rows to Carrier.",
      );
    }
    if (nextCol === "category") nextCol = "status";
    if (nextMeasure === "amount_usd") {
      nextMeasure = "record_count";
      warnings.push(
        "Shipments track delivery times & counts (no order amount stored on shipment rows) — switched Measure to Shipment Count.",
      );
    }
  }

  if (nextCol !== "none" && (nextRow as string) === (nextCol as string)) {
    nextCol = "none";
    warnings.push(
      "Rows and Columns cannot use the same field — switched Compare Across to Summary Only.",
    );
  }
  const timeDims = new Set(["year", "quarter", "month"]);
  if (nextCol !== "none" && timeDims.has(nextRow) && timeDims.has(nextCol)) {
    nextCol = "none";
    warnings.push(
      "Rows and Columns cannot both be calendar periods — switched Columns to Summary Only.",
    );
  }

  return { rowDim: nextRow, colDim: nextCol, measure: nextMeasure, warnings };
}

export function computeOperationsOlapPivot(
  ops: {
    operatingExpenses: OperatingExpenseRecord[];
    returnsRefunds: ReturnRefundRecord[];
    shipments: ShipmentRecord[];
  },
  dataset: OpsOlapDataset,
  rowDim: OpsOlapRowDim,
  colDim: OpsOlapColDim,
  measure: OpsOlapMeasure,
): OlapPivotResult {
  const guarded = validateAndNormalizeOpsOlapQuery(
    dataset,
    rowDim,
    colDim,
    measure,
  );
  const datePart = (iso: string, mode: "year" | "quarter" | "month") => {
    if (!/^\d{4}-\d{2}/.test(iso)) return "Unknown";
    const y = iso.slice(0, 4);
    const mNum = Number(iso.slice(5, 7));
    if (mode === "year") return y;
    if (mode === "quarter") return `${y} Q${Math.ceil(mNum / 3)}`;
    return iso.slice(0, 7);
  };
  const orgLabel = (slug: string) =>
    slug === "manga"
      ? "Manga & Light Novel"
      : slug === "merchandise"
        ? "Merchandise (LOXADA ACM)"
        : "Anime";

  if (dataset === "expenses") {
    const pick = (e: OperatingExpenseRecord, dim: OpsOlapRowDim | OpsOlapColDim) => {
      if (dim === "none") return "All Expenses";
      if (dim === "category") return e.category || "Operating";
      if (dim === "organization") return orgLabel(e.orgSlug);
      return datePart(e.expenseDate, dim === "year" || dim === "quarter" ? dim : "month");
    };
    return buildPivotResult(
      ops.operatingExpenses,
      (e) => pick(e, guarded.rowDim),
      (e) => pick(e, guarded.colDim),
      (e) => ({
        primary: guarded.measure === "record_count" ? 1 : e.amountUsd,
        secondary: 1,
        count: 1,
      }),
      false,
      "value_desc",
    );
  }

  if (dataset === "returns") {
    const pick = (r: ReturnRefundRecord, dim: OpsOlapRowDim | OpsOlapColDim) => {
      if (dim === "none") return "All Returns";
      if (dim === "reason") return r.reason || "Unspecified";
      if (dim === "status") return (r.status || "requested").toUpperCase();
      if (dim === "organization") return orgLabel(r.orgSlug);
      return datePart(r.createdAt, dim === "year" || dim === "quarter" ? dim : "month");
    };
    return buildPivotResult(
      ops.returnsRefunds,
      (r) => pick(r, guarded.rowDim),
      (r) => pick(r, guarded.colDim),
      (r) => ({
        primary: guarded.measure === "record_count" ? 1 : r.refundAmountUsd,
        secondary: 1,
        count: 1,
      }),
      false,
      "value_desc",
    );
  }

  const pickShip = (s: ShipmentRecord, dim: OpsOlapRowDim | OpsOlapColDim) => {
    if (dim === "none") return "All Shipments";
    if (dim === "carrier") return s.carrier || "Unassigned Carrier";
    if (dim === "status") return (s.status || "pending").toUpperCase();
    if (dim === "organization") return orgLabel(s.orgSlug);
    return datePart(s.createdAt, dim === "year" || dim === "quarter" ? dim : "month");
  };
  const isAvg =
    guarded.measure === "avg_wait_days" || guarded.measure === "avg_transit_days";
  return buildPivotResult(
    ops.shipments,
    (s) => pickShip(s, guarded.rowDim),
    (s) => pickShip(s, guarded.colDim),
    (s) => {
      if (guarded.measure === "avg_wait_days") {
        const val = s.waitDaysTotal;
        return {
          primary: val !== null && Number.isFinite(val) ? val : 0,
          secondary: 1,
          count: val !== null && Number.isFinite(val) ? 1 : 0,
        };
      }
      if (guarded.measure === "avg_transit_days") {
        const val = s.transitDays;
        return {
          primary: val !== null && Number.isFinite(val) ? val : 0,
          secondary: 1,
          count: val !== null && Number.isFinite(val) ? 1 : 0,
        };
      }
      return { primary: 1, secondary: 1, count: 1 };
    },
    isAvg,
    "value_desc",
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
