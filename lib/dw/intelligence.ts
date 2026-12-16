import { isRealizedTransaction } from "@/lib/dw/olap";
import {
  EngagementFactRecord,
  InventoryMovementRecord,
  OperatingExpenseRecord,
  OrderStatusEventRecord,
  OrganizationRecord,
  ReturnRefundRecord,
  ScdProductVersion,
  ShipmentRecord,
  SubscriptionFactRecord,
  SupplierPoRecord,
  UnifiedCustomer,
  UnifiedProduct,
  UnifiedTransaction,
  UnifiedVariant,
  WholeLoxadaIntelligence,
} from "@/lib/types";

function normalizeFranchiseKey(raw: string): string {
  const s = (raw || "")
    .toLowerCase()
    .replace(/:\s*kimetsu no yaiba/gi, "")
    .replace(/\s*\/\s*shippuden/gi, "")
    .replace(/\s*\/\s*z/gi, "")
    .replace(/\s+vol\.\s*\d+.*$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (s === "pokemon" || s === "pok mon") return "pokemon";
  return s;
}

function isPlaceholderEmail(email: string): boolean {
  const lower = (email || "").toLowerCase();
  return (
    !lower.includes("@") ||
    lower.endsWith("@manga.loxada.com") ||
    lower.endsWith("@anime.loxada.com") ||
    lower.endsWith("@merch.loxada.com") ||
    lower === "guest@merch.loxada.com"
  );
}

export function computeWholeLoxadaIntelligence(params: {
  dataMode: "warehouse" | "live";
  dwAvailable: boolean;
  organizations: OrganizationRecord[];
  products: UnifiedProduct[];
  variants: UnifiedVariant[];
  transactions: UnifiedTransaction[];
  customers: UnifiedCustomer[];
  engagementFacts: EngagementFactRecord[];
  subscriptionFacts: SubscriptionFactRecord[];
  ops: {
    operatingExpenses: OperatingExpenseRecord[];
    returnsRefunds: ReturnRefundRecord[];
    shipments: ShipmentRecord[];
    supplierPos: SupplierPoRecord[];
    inventoryMovements: InventoryMovementRecord[];
    orderStatusEvents: OrderStatusEventRecord[];
  };
  scdHistory: ScdProductVersion[];
  bronzeHistoryCount: number;
  recentChanges: { table: string; count: number }[];
  latestRunAt: string | null;
  merchSuppliersCount?: number;
}): WholeLoxadaIntelligence {
  const {
    dataMode,
    dwAvailable,
    products,
    variants,
    transactions,
    customers,
    engagementFacts,
    subscriptionFacts,
    ops,
    scdHistory,
    bronzeHistoryCount,
    recentChanges,
    latestRunAt,
    merchSuppliersCount,
  } = params;

  const currentMonth = new Date().toISOString().slice(0, 7);

  // 1. DESCRIPTIVE WATERFALL: Gross Realized -> -COGS -> -OpEx -> -Returns = Net Profit
  let storeSalesUsd = 0;
  let cogsUsd = 0;
  let cancelledLostUsd = 0;
  let cancelledCount = 0;
  let animeApprovedPayUsd = 0;
  let animePendingPayCount = 0;
  let mangaPrintRevUsd = 0;
  let mangaDigitalRevUsd = 0;
  const distinctOrders = new Set<string>();

  for (const tx of transactions) {
    if (tx.orgSlug === "anime") {
      if (tx.paymentStatus === "paid") animeApprovedPayUsd += tx.totalAmountUsd;
      if (tx.paymentStatus === "pending") animePendingPayCount += 1;
      continue;
    }

    distinctOrders.add(`${tx.orgSlug}:${tx.externalTxId}`);
    if (!isRealizedTransaction(tx)) {
      cancelledCount += 1;
      cancelledLostUsd += tx.totalAmountUsd;
      continue;
    }

    storeSalesUsd += tx.totalAmountUsd;
    cogsUsd += (tx.unitCostUsd ?? 0) * tx.quantity;
    if (tx.orgSlug === "manga") {
      if (tx.productName.toLowerCase().includes("(digital)")) {
        mangaDigitalRevUsd += tx.totalAmountUsd;
      } else {
        mangaPrintRevUsd += tx.totalAmountUsd;
      }
    }
  }

  const subMrrUsd = subscriptionFacts.reduce((s, f) => s + f.mrrUsd, 0);
  const animeTotalSubs = subscriptionFacts.reduce(
    (s, f) => s + f.activeCount,
    0,
  );
  const animePaidSubs = subscriptionFacts
    .filter((f) => f.subscriptionType !== "free")
    .reduce((s, f) => s + f.activeCount, 0);

  const grossRealizedUsd = Number((storeSalesUsd + subMrrUsd).toFixed(2));
  const opExUsd = ops.operatingExpenses.reduce((s, e) => s + e.amountUsd, 0);
  const validReturns = ops.returnsRefunds.filter(
    (r) => r.status.toLowerCase() !== "rejected",
  );
  const returnsRefundsUsd = validReturns.reduce(
    (s, r) => s + r.refundAmountUsd,
    0,
  );
  const netProfitUsd = Number(
    (grossRealizedUsd - cogsUsd - opExUsd - returnsRefundsUsd).toFixed(2),
  );
  const netMarginPct =
    grossRealizedUsd > 0
      ? Number(((netProfitUsd / grossRealizedUsd) * 100).toFixed(1))
      : 0;

  // 2. DESCRIPTIVE TOP FRANCHISES PIE (Combined Store vs. Merchandise-Only)
  const buildFranchisePie = (txSubset: UnifiedTransaction[]) => {
    const revMap = new Map<string, number>();
    for (const tx of txSubset) {
      const label = tx.titleName || tx.orgName;
      revMap.set(label, (revMap.get(label) ?? 0) + tx.totalAmountUsd);
    }
    const sorted = Array.from(revMap.entries()).sort((a, b) => b[1] - a[1]);
    const total = Math.max(
      sorted.reduce((s, [, v]) => s + v, 0),
      1,
    );
    const top = sorted.slice(0, 5);
    const others = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
    return [
      ...top.map(([label, val]) => ({
        label,
        valueUsd: Number(val.toFixed(2)),
        sharePct: Number(((val / total) * 100).toFixed(1)),
      })),
      ...(others > 0
        ? [
            {
              label: "Other Titles & Merch",
              valueUsd: Number(others.toFixed(2)),
              sharePct: Number(((others / total) * 100).toFixed(1)),
            },
          ]
        : []),
    ];
  };

  const realizedStoreTxs = transactions.filter(
    (tx) => tx.orgSlug !== "anime" && isRealizedTransaction(tx),
  );
  const topFranchisesPie = buildFranchisePie(realizedStoreTxs);
  const merchFranchisesPie = buildFranchisePie(
    realizedStoreTxs.filter((tx) => tx.orgSlug === "merchandise"),
  );

  // 3. MONTHLY OPERATIONS, WAIT TIME & NET PROFIT TABLE (clamped <= currentMonth)
  const monthBuckets = new Map<
    string,
    {
      orders: Set<string>;
      cancelledOrders: Set<string>;
      realizedUsd: number;
      cogsUsd: number;
      opExAndReturnsUsd: number;
      returnsCount: number;
      waitDaysSum: number;
      waitDaysCount: number;
      leadDaysSum: number;
      leadDaysCount: number;
    }
  >();
  const ensureMonth = (ym: string) => {
    let b = monthBuckets.get(ym);
    if (!b) {
      b = {
        orders: new Set<string>(),
        cancelledOrders: new Set<string>(),
        realizedUsd: 0,
        cogsUsd: 0,
        opExAndReturnsUsd: 0,
        returnsCount: 0,
        waitDaysSum: 0,
        waitDaysCount: 0,
        leadDaysSum: 0,
        leadDaysCount: 0,
      };
      monthBuckets.set(ym, b);
    }
    return b;
  };

  for (const tx of transactions) {
    if (tx.orgSlug === "anime") continue;
    const ym = tx.txDate.slice(0, 7);
    if (!ym || ym > currentMonth) continue;
    const b = ensureMonth(ym);
    const ordKey = `${tx.orgSlug}:${tx.externalTxId}`;
    b.orders.add(ordKey);
    if (!isRealizedTransaction(tx)) {
      b.cancelledOrders.add(ordKey);
    } else {
      b.realizedUsd += tx.totalAmountUsd;
      b.cogsUsd += (tx.unitCostUsd ?? 0) * tx.quantity;
    }
  }
  for (const exp of ops.operatingExpenses) {
    const ym = exp.expenseDate.slice(0, 7);
    if (!ym || ym > currentMonth) continue;
    ensureMonth(ym).opExAndReturnsUsd += exp.amountUsd;
  }
  for (const ret of validReturns) {
    const ym = ret.createdAt.slice(0, 7);
    if (!ym || ym > currentMonth) continue;
    const b = ensureMonth(ym);
    b.opExAndReturnsUsd += ret.refundAmountUsd;
    b.returnsCount += 1;
  }
  for (const sh of ops.shipments) {
    if (sh.waitDaysTotal === null) continue;
    const ym = (sh.shippedAt || sh.createdAt).slice(0, 7);
    if (!ym || ym > currentMonth) continue;
    const b = ensureMonth(ym);
    b.waitDaysSum += sh.waitDaysTotal;
    b.waitDaysCount += 1;
  }
  for (const po of ops.supplierPos) {
    if (po.leadDays === null) continue;
    const ym = (po.receivedAt || po.orderedAt).slice(0, 7);
    if (!ym || ym > currentMonth) continue;
    const b = ensureMonth(ym);
    b.leadDaysSum += po.leadDays;
    b.leadDaysCount += 1;
  }

  const monthlyOps = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, b]) => {
      const orders = b.orders.size;
      const avgWaitDays =
        b.waitDaysCount > 0
          ? Number((b.waitDaysSum / b.waitDaysCount).toFixed(1))
          : null;
      const avgLeadDays =
        b.leadDaysCount > 0
          ? Number((b.leadDaysSum / b.leadDaysCount).toFixed(1))
          : null;
      const cancelReturnPct =
        orders > 0
          ? Number(
              (
                ((b.cancelledOrders.size + b.returnsCount) / orders) *
                100
              ).toFixed(1),
            )
          : 0;
      const fulfilledPct = Number(
        Math.max(0, 100 - cancelReturnPct).toFixed(1),
      );
      const netProfit = Number(
        (b.realizedUsd - b.cogsUsd - b.opExAndReturnsUsd).toFixed(2),
      );
      const statusFlag: "ok" | "warn" | "danger" =
        netProfit < 0 ||
        cancelReturnPct >= 15 ||
        (avgWaitDays !== null && avgWaitDays >= 12)
          ? "danger"
          : cancelReturnPct >= 8 || (avgWaitDays !== null && avgWaitDays >= 9)
            ? "warn"
            : "ok";
      const lossCause: "healthy" | "cancellations" | "opex_overrun" =
        statusFlag === "ok"
          ? "healthy"
          : cancelReturnPct >= 10 || (avgWaitDays !== null && avgWaitDays >= 9)
            ? "cancellations"
            : "opex_overrun";
      return {
        month,
        orders,
        avgWaitDays,
        avgLeadDays,
        cancelReturnPct,
        fulfilledPct,
        opExAndReturnsUsd: Number(b.opExAndReturnsUsd.toFixed(2)),
        netProfitUsd: netProfit,
        statusFlag,
        lossCause,
      };
    });

  // 4. DIAGNOSTIC FRANCHISE CROSS-COVERAGE (Manga <-> Anime <-> Merch)
  const covMap = new Map<
    string,
    {
      display: string;
      mangaFollows: number;
      animeRating: number;
      animeEpisodes: number;
      merchRevenueUsd: number;
    }
  >();
  const ensureCov = (rawTitle: string) => {
    const key = normalizeFranchiseKey(rawTitle);
    let rec = covMap.get(key);
    if (!rec) {
      rec = {
        display: rawTitle,
        mangaFollows: 0,
        animeRating: 0,
        animeEpisodes: 0,
        merchRevenueUsd: 0,
      };
      covMap.set(key, rec);
    }
    return rec;
  };
  for (const e of engagementFacts) {
    const rec = ensureCov(e.titleName);
    if (e.orgSlug === "manga") {
      rec.mangaFollows += e.followsOrFavorites;
    } else if (e.orgSlug === "anime") {
      rec.animeRating = Math.max(rec.animeRating, e.rating);
      rec.animeEpisodes += e.episodeOrChapterCount;
    }
  }
  for (const p of products) {
    if (p.orgSlug === "merchandise" && p.seriesTitle) {
      ensureCov(p.seriesTitle);
    }
  }
  for (const tx of transactions) {
    if (tx.orgSlug === "merchandise" && isRealizedTransaction(tx)) {
      const rec = ensureCov(tx.titleName);
      rec.merchRevenueUsd += tx.totalAmountUsd;
    }
  }
  const allCovRows = Array.from(covMap.values())
    .filter((c) => {
      const k = normalizeFranchiseKey(c.display);
      return k !== "loxada merch" && k !== "original ip" && k !== "";
    })
    .map((c) => {
      const hasMerch = c.merchRevenueUsd > 0;
      const hasManga = c.mangaFollows > 0;
      const hasAnime = c.animeEpisodes > 0 || c.animeRating > 0;
      const activeUnits = [hasMerch, hasManga, hasAnime].filter(Boolean).length;
      const originType: "shared" | "merch_licensed" | "manga_orig" | "anime_orig" =
        activeUnits >= 2
          ? "shared"
          : hasManga
            ? "manga_orig"
            : hasAnime
              ? "anime_orig"
              : "merch_licensed";

      let gapNote = "Merchandise only — 0 Manga or Anime tie-in";
      if (hasMerch && hasAnime && hasManga) {
        gapNote = "Full 3-unit IP active (Manga + Anime + Merch)";
      } else if (hasMerch && hasAnime) {
        gapNote = "Shared Anime + Merch IP active";
      } else if (hasManga && hasAnime) {
        gapNote = "Shared Manga + Anime IP — missing Merch tie-in";
      } else if (hasMerch && hasManga) {
        gapNote = "Shared Manga + Merch IP — no Anime episodes yet";
      } else if (hasMerch) {
        gapNote = "Top Merch IP — 0 Anime episodes or Manga tie-in";
      } else if (hasManga) {
        gapNote = `Popular Manga (${c.mangaFollows} follows) — 0 Merch or Anime tie-in`;
      } else if (hasAnime) {
        gapNote = `Anime streaming (${c.animeEpisodes} eps, ${c.animeRating.toFixed(1)}/10) — 0 Merch sales`;
      }

      return {
        franchise: c.display,
        mangaFollows: c.mangaFollows,
        animeRating: Number(c.animeRating.toFixed(1)),
        animeEpisodes: c.animeEpisodes,
        merchRevenueUsd: Number(c.merchRevenueUsd.toFixed(2)),
        gapNote,
        originType,
      };
    });

  // Balance picks across all 3 business units so Merch USD doesn't bury Manga/Anime originals
  const pickedFranchises = new Set<string>();
  const pickTop = (
    predicate: (r: (typeof allCovRows)[0]) => boolean,
    sortFn: (a: (typeof allCovRows)[0], b: (typeof allCovRows)[0]) => number,
    limit: number,
  ) => {
    const out: (typeof allCovRows)[0][] = [];
    for (const r of allCovRows.filter(predicate).sort(sortFn)) {
      if (pickedFranchises.has(r.franchise)) continue;
      pickedFranchises.add(r.franchise);
      out.push(r);
      if (out.length >= limit) break;
    }
    return out;
  };

  const franchiseCoverage = [
    ...pickTop(
      (r) => r.originType === "shared",
      (a, b) => b.merchRevenueUsd + b.mangaFollows * 20 - (a.merchRevenueUsd + a.mangaFollows * 20),
      3,
    ),
    ...pickTop(
      (r) => r.originType === "merch_licensed",
      (a, b) => b.merchRevenueUsd - a.merchRevenueUsd,
      2,
    ),
    ...pickTop(
      (r) => r.originType === "manga_orig",
      (a, b) => b.mangaFollows - a.mangaFollows,
      2,
    ),
    ...pickTop(
      (r) => r.originType === "anime_orig",
      (a, b) => b.animeRating * 10 + b.animeEpisodes - (a.animeRating * 10 + a.animeEpisodes),
      2,
    ),
    ...pickTop(
      () => true,
      (a, b) => b.merchRevenueUsd + b.mangaFollows * 10 - (a.merchRevenueUsd + a.mangaFollows * 10),
      10,
    ),
  ].slice(0, 8);

  // 5. SUPPLY & AUDIENCE HEALTH DIAGNOSTICS
  const merchProducts = products.filter((p) => p.orgSlug === "merchandise");
  const merchVariants = variants.filter((v) => v.orgSlug === "merchandise");
  const trackedVariantProducts = new Set(merchVariants.map((v) => v.productId))
    .size;
  const zeroStockVariants = merchVariants.filter((v) => v.stock <= 0).length;
  const lowStockVariants = merchVariants.filter(
    (v) => v.stock > 0 && v.stock <= v.reorderThreshold,
  ).length;
  const activePoSuppliers = new Set(
    ops.supplierPos.map((p) => p.supplierName),
  ).size;
  const completedPos = ops.supplierPos.filter((p) => p.leadDays !== null);
  const avgSupplierLeadDays =
    completedPos.length > 0
      ? Number(
          (
            completedPos.reduce((s, p) => s + (p.leadDays ?? 0), 0) /
            completedPos.length
          ).toFixed(1),
        )
      : null;
  const onTimePoPct =
    completedPos.length > 0
      ? Number(
          (
            (completedPos.filter((p) => !p.isLate).length /
              completedPos.length) *
            100
          ).toFixed(1),
        )
      : null;

  const deliveredShipments = ops.shipments.filter(
    (s) => s.waitDaysTotal !== null,
  );
  const avgDeliveryWaitDays =
    deliveredShipments.length > 0
      ? Number(
          (
            deliveredShipments.reduce((s, sh) => s + (sh.waitDaysTotal ?? 0), 0) /
            deliveredShipments.length
          ).toFixed(1),
        )
      : null;
  const avgTransitDays =
    deliveredShipments.length > 0
      ? Number(
          (
            deliveredShipments.reduce((s, sh) => s + (sh.transitDays ?? 0), 0) /
            deliveredShipments.length
          ).toFixed(1),
        )
      : null;

  const emailsByOrg = new Map<string, Set<string>>();
  for (const c of customers) {
    if (!c.email || isPlaceholderEmail(c.email)) continue;
    const em = c.email.toLowerCase().trim();
    const set = emailsByOrg.get(em) ?? new Set<string>();
    set.add(c.primaryOrgSlug);
    emailsByOrg.set(em, set);
  }
  let crossOrgOverlapCount = 0;
  for (const orgs of emailsByOrg.values()) {
    if (orgs.size > 1) crossOrgOverlapCount += 1;
  }

  const opExMap = new Map<string, number>();
  for (const e of ops.operatingExpenses) {
    opExMap.set(e.category, (opExMap.get(e.category) ?? 0) + e.amountUsd);
  }
  const opExBreakdown = Array.from(opExMap.entries())
    .map(([category, amountUsd]) => ({
      category,
      amountUsd: Number(amountUsd.toFixed(2)),
    }))
    .sort((a, b) => b.amountUsd - a.amountUsd);

  // 6. PREDICTIVE STOCKOUT RUNWAY & SCD2 PRICE IMPACTS
  const ninetyDaysAgoMs = Date.now() - 90 * 86400000;
  const unitsSoldByName = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.orgSlug !== "merchandise" || !isRealizedTransaction(tx)) continue;
    const ms = new Date(tx.txDate).getTime();
    if (Number.isFinite(ms) && ms >= ninetyDaysAgoMs && ms <= Date.now()) {
      const key = tx.productName.toLowerCase();
      unitsSoldByName.set(key, (unitsSoldByName.get(key) ?? 0) + tx.quantity);
    }
  }
  const stockoutRunway = merchVariants
    .map((v) => {
      const fullKey = `${v.productName} (${v.sizeOrFormat})`.toLowerCase();
      const sold90 = unitsSoldByName.get(fullKey) ?? 0;
      const avgDailyUnits = Number((sold90 / 90).toFixed(2));
      const estDaysLeft =
        v.stock <= 0
          ? 0
          : avgDailyUnits > 0
            ? Math.round(v.stock / avgDailyUnits)
            : 999;
      return {
        sku: v.sku,
        productName: v.productName,
        sizeOrFormat: v.sizeOrFormat,
        stock: v.stock,
        avgDailyUnits,
        estDaysLeft,
      };
    })
    .filter((r) => r.estDaysLeft <= 60)
    .sort((a, b) => a.estDaysLeft - b.estDaysLeft)
    .slice(0, 8);

  const scdByNatural = new Map<string, ScdProductVersion[]>();
  for (const row of scdHistory) {
    const arr = scdByNatural.get(row.naturalProductId) ?? [];
    arr.push(row);
    scdByNatural.set(row.naturalProductId, arr);
  }
  const priceImpacts: WholeLoxadaIntelligence["priceImpacts"] = [];
  for (const [natId, versions] of scdByNatural.entries()) {
    const cur = versions.find((v) => v.isCurrent);
    const old = versions.find(
      (v) => !v.isCurrent && v.unitPriceUsd !== cur?.unitPriceUsd,
    );
    if (cur && old) {
      priceImpacts.push({
        naturalProductId: natId,
        productName: cur.productName,
        oldPriceUsd: old.unitPriceUsd,
        newPriceUsd: cur.unitPriceUsd,
        changedAt: cur.effectiveFrom,
      });
    }
  }

  // 7. HOLDING-COMPANY ANALYTICS (Multi-Year YoY, Unit Economics, Catalog Productivity, Buyer Retention, Provenance)
  const yearBuckets = new Map<
    string,
    {
      grossUsd: number;
      mangaUsd: number;
      merchUsd: number;
      animeUsd: number;
      cogsUsd: number;
      opExReturnsUsd: number;
      orders: Set<string>;
      cancelled: Set<string>;
    }
  >();
  const ensureYear = (y: string) => {
    let b = yearBuckets.get(y);
    if (!b) {
      b = {
        grossUsd: 0,
        mangaUsd: 0,
        merchUsd: 0,
        animeUsd: 0,
        cogsUsd: 0,
        opExReturnsUsd: 0,
        orders: new Set(),
        cancelled: new Set(),
      };
      yearBuckets.set(y, b);
    }
    return b;
  };

  let mangaGrossUsd = 0;
  let mangaCogsUsd = 0;
  let mangaOrders = 0;
  let mangaCancelled = 0;
  let merchGrossUsd = 0;
  let merchCogsUsd = 0;
  let merchOrders = 0;
  let merchCancelled = 0;
  let animeTotalOrders = 0;
  let animeCancelled = 0;

  let organicItemsCount = 0;
  let simulatedItemsCount = 0;

  const prodStatsByName = new Map<
    string,
    { name: string; orgSlug: string; revenueUsd: number; unitsSold: number }
  >();

  const buyerStats = new Map<
    string,
    { orders: Set<string>; spentUsd: number; lastMs: number }
  >();

  for (const tx of transactions) {
    const isSim =
      tx.externalTxId.startsWith("SIM-") ||
      (tx.customerEmail || "").toLowerCase().endsWith(".invalid");
    if (isSim) simulatedItemsCount += 1;
    else organicItemsCount += 1;

    const ym = tx.txDate.slice(0, 7);
    const yr = tx.txDate.slice(0, 4);
    const validTime = Boolean(ym && ym <= currentMonth && /^\d{4}$/.test(yr));
    const realized = isRealizedTransaction(tx);

    if (tx.orgSlug === "manga") {
      mangaOrders += 1;
      if (!realized) mangaCancelled += 1;
      else {
        mangaGrossUsd += tx.totalAmountUsd;
        mangaCogsUsd += (tx.unitCostUsd ?? 0) * tx.quantity;
      }
    } else if (tx.orgSlug === "merchandise") {
      merchOrders += 1;
      if (!realized) merchCancelled += 1;
      else {
        merchGrossUsd += tx.totalAmountUsd;
        merchCogsUsd += (tx.unitCostUsd ?? 0) * tx.quantity;
      }
    } else if (tx.orgSlug === "anime") {
      animeTotalOrders += 1;
      if (!realized && tx.paymentStatus !== "pending") animeCancelled += 1;
    }

    if (validTime) {
      const yb = ensureYear(yr);
      const ordKey = `${tx.orgSlug}:${tx.externalTxId}`;
      yb.orders.add(ordKey);
      if (!realized) {
        yb.cancelled.add(ordKey);
      } else {
        yb.grossUsd += tx.totalAmountUsd;
        yb.cogsUsd += (tx.unitCostUsd ?? 0) * tx.quantity;
        if (tx.orgSlug === "manga") yb.mangaUsd += tx.totalAmountUsd;
        else if (tx.orgSlug === "merchandise") yb.merchUsd += tx.totalAmountUsd;
        else if (tx.orgSlug === "anime") yb.animeUsd += tx.totalAmountUsd;
      }
    }

    if (realized && tx.orgSlug !== "anime") {
      const cleanName = tx.productName.replace(/\s*\([^)]+\)\s*$/, "").trim();
      const pKey = `${tx.orgSlug}:${cleanName.toLowerCase()}`;
      const prevP = prodStatsByName.get(pKey) ?? {
        name: cleanName || tx.productName,
        orgSlug: tx.orgSlug,
        revenueUsd: 0,
        unitsSold: 0,
      };
      prevP.revenueUsd += tx.totalAmountUsd;
      prevP.unitsSold += tx.quantity;
      prodStatsByName.set(pKey, prevP);

      const cleanEmail = (tx.customerEmail || "").toLowerCase().trim();
      const bKey =
        cleanEmail && !isPlaceholderEmail(cleanEmail)
          ? cleanEmail
          : `${tx.orgSlug}:${tx.customerId}`;
      const ms = new Date(tx.txDate).getTime();
      const prevB = buyerStats.get(bKey) ?? {
        orders: new Set<string>(),
        spentUsd: 0,
        lastMs: 0,
      };
      prevB.orders.add(`${tx.orgSlug}:${tx.externalTxId}`);
      prevB.spentUsd += tx.totalAmountUsd;
      if (Number.isFinite(ms) && ms <= Date.now() && ms > prevB.lastMs) {
        prevB.lastMs = ms;
      }
      buyerStats.set(bKey, prevB);
    }
  }

  for (const exp of ops.operatingExpenses) {
    const yr = exp.expenseDate.slice(0, 4);
    const ym = exp.expenseDate.slice(0, 7);
    if (ym && ym <= currentMonth && /^\d{4}$/.test(yr)) {
      ensureYear(yr).opExReturnsUsd += exp.amountUsd;
    }
  }
  for (const ret of validReturns) {
    const yr = ret.createdAt.slice(0, 4);
    const ym = ret.createdAt.slice(0, 7);
    if (ym && ym <= currentMonth && /^\d{4}$/.test(yr)) {
      ensureYear(yr).opExReturnsUsd += ret.refundAmountUsd;
    }
  }

  const sortedYears = Array.from(yearBuckets.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const yearlyPerformance = sortedYears.map(([year, b], idx) => {
    const prevGross = idx > 0 ? sortedYears[idx - 1][1].grossUsd : 0;
    const yoyGrowthPct =
      idx > 0 && prevGross > 0
        ? Number((((b.grossUsd - prevGross) / prevGross) * 100).toFixed(1))
        : null;
    const orders = b.orders.size;
    const cancelRatePct =
      orders > 0 ? Number(((b.cancelled.size / orders) * 100).toFixed(1)) : 0;
    return {
      year,
      grossUsd: Number(b.grossUsd.toFixed(2)),
      mangaUsd: Number(b.mangaUsd.toFixed(2)),
      merchUsd: Number(b.merchUsd.toFixed(2)),
      animeUsd: Number(b.animeUsd.toFixed(2)),
      netProfitUsd: Number((b.grossUsd - b.cogsUsd - b.opExReturnsUsd).toFixed(2)),
      orders,
      cancelRatePct,
      yoyGrowthPct,
    };
  });

  const merchReturnsUsd = validReturns
    .filter((r) => r.orgSlug === "merchandise")
    .reduce((s, r) => s + r.refundAmountUsd, 0);
  const mangaReturnsUsd = validReturns
    .filter((r) => r.orgSlug === "manga")
    .reduce((s, r) => s + r.refundAmountUsd, 0);

  const animeMrrUsd = subscriptionFacts
    .filter((f) => f.activeCount > 0)
    .reduce((s, f) => s + f.mrrUsd, 0);
  const animeUnitGrossUsd = Math.max(animeApprovedPayUsd, animeMrrUsd);

  const totalCombinedUnitsUsd = Math.max(
    mangaGrossUsd + merchGrossUsd + animeUnitGrossUsd,
    0.01,
  );

  const orgSharePie = [
    {
      label: "Merchandise (LOXADA ACM)",
      orgSlug: "merchandise",
      valueUsd: Number(merchGrossUsd.toFixed(2)),
      sharePct: Number(((merchGrossUsd / totalCombinedUnitsUsd) * 100).toFixed(1)),
    },
    {
      label: "Manga & Light Novel",
      orgSlug: "manga",
      valueUsd: Number(mangaGrossUsd.toFixed(2)),
      sharePct: Number(((mangaGrossUsd / totalCombinedUnitsUsd) * 100).toFixed(1)),
    },
    {
      label: "Anime Streaming",
      orgSlug: "anime",
      valueUsd: Number(animeUnitGrossUsd.toFixed(2)),
      sharePct: Number(
        ((animeUnitGrossUsd / totalCombinedUnitsUsd) * 100).toFixed(1),
      ),
    },
  ];

  const makeUnitRow = (
    orgSlug: string,
    orgCode: string,
    orgName: string,
    gross: number,
    cogs: number,
    opEx: number,
    returns: number,
    ordersCnt: number,
    cancelledCnt: number,
  ) => {
    const netProfit = Number((gross - cogs - opEx - returns).toFixed(2));
    const margin = gross > 0 ? Number(((netProfit / gross) * 100).toFixed(1)) : 0;
    const cancelRate =
      ordersCnt > 0 ? Number(((cancelledCnt / ordersCnt) * 100).toFixed(1)) : 0;
    const verdict: "good" | "watch" | "bad" =
      netProfit < 0 || cancelRate >= 15
        ? "bad"
        : gross < 50 || margin < 15 || cancelRate >= 8
          ? "watch"
          : "good";
    return {
      orgSlug,
      orgCode,
      orgName,
      grossUsd: Number(gross.toFixed(2)),
      sharePct: Number(((gross / totalCombinedUnitsUsd) * 100).toFixed(1)),
      cogsUsd: Number(cogs.toFixed(2)),
      opExUsd: Number(opEx.toFixed(2)),
      returnsUsd: Number(returns.toFixed(2)),
      netProfitUsd: netProfit,
      netMarginPct: margin,
      orderCount: ordersCnt,
      cancelledCount: cancelledCnt,
      cancelRatePct: cancelRate,
      verdict,
    };
  };

  const unitEconomics = [
    makeUnitRow(
      "merchandise",
      "ORG-C",
      "Merchandise (LOXADA ACM)",
      merchGrossUsd,
      merchCogsUsd,
      0,
      merchReturnsUsd,
      merchOrders,
      merchCancelled,
    ),
    makeUnitRow(
      "manga",
      "ORG-A",
      "Manga & Light Novel",
      mangaGrossUsd,
      mangaCogsUsd,
      opExUsd,
      mangaReturnsUsd,
      mangaOrders,
      mangaCancelled,
    ),
    makeUnitRow(
      "anime",
      "ORG-B",
      "Anime Streaming",
      animeUnitGrossUsd,
      0,
      0,
      0,
      animeTotalOrders,
      animeCancelled,
    ),
  ];

  const storeProducts = products.filter((p) => p.orgSlug !== "anime");
  const mangaProdList = storeProducts.filter((p) => p.orgSlug === "manga");
  const merchProdList = storeProducts.filter((p) => p.orgSlug === "merchandise");

  const hasProdSold = (p: UnifiedProduct) => {
    const k = `${p.orgSlug}:${p.name.trim().toLowerCase()}`;
    return (prodStatsByName.get(k)?.revenueUsd ?? 0) > 0;
  };
  const mangaSelling = mangaProdList.filter(hasProdSold).length;
  const merchSelling = merchProdList.filter(hasProdSold).length;
  const sellingProducts = mangaSelling + merchSelling;
  const totalStoreProds = storeProducts.length;
  const unsoldProducts = Math.max(0, totalStoreProds - sellingProducts);
  const unsoldPct =
    totalStoreProds > 0
      ? Number(((unsoldProducts / totalStoreProds) * 100).toFixed(1))
      : 0;

  const sortedTopProds = Array.from(prodStatsByName.values()).sort(
    (a, b) => b.revenueUsd - a.revenueUsd,
  );
  const top10Rev = sortedTopProds
    .slice(0, 10)
    .reduce((s, p) => s + p.revenueUsd, 0);
  const allProdRev = Math.max(
    sortedTopProds.reduce((s, p) => s + p.revenueUsd, 0),
    0.01,
  );
  const top10SharePct = Number(((top10Rev / allProdRev) * 100).toFixed(1));

  const cutoff180Ms = Date.now() - 180 * 86400000;
  let oneTimeBuyers = 0;
  let repeatBuyers = 0;
  let oneTimeSpent = 0;
  let repeatSpent = 0;
  let dormantBuyers180d = 0;
  for (const b of buyerStats.values()) {
    if (b.orders.size >= 2) {
      repeatBuyers += 1;
      repeatSpent += b.spentUsd;
    } else {
      oneTimeBuyers += 1;
      oneTimeSpent += b.spentUsd;
    }
    if (b.lastMs > 0 && b.lastMs < cutoff180Ms) {
      dormantBuyers180d += 1;
    }
  }
  const totalBuyerEntities = oneTimeBuyers + repeatBuyers;
  const totalBuyerSpent = Math.max(oneTimeSpent + repeatSpent, 0.01);

  const totalTxItems = Math.max(organicItemsCount + simulatedItemsCount, 1);

  const monthlyOrgMap = new Map<
    string,
    { merchUsd: number; mangaUsd: number; animeUsd: number }
  >();
  for (const tx of transactions) {
    if (!isRealizedTransaction(tx)) continue;
    const ym = tx.txDate.slice(0, 7);
    if (!ym || ym > currentMonth) continue;
    const rec = monthlyOrgMap.get(ym) ?? {
      merchUsd: 0,
      mangaUsd: 0,
      animeUsd: 0,
    };
    if (tx.orgSlug === "merchandise") rec.merchUsd += tx.totalAmountUsd;
    else if (tx.orgSlug === "manga") rec.mangaUsd += tx.totalAmountUsd;
    else if (tx.orgSlug === "anime") rec.animeUsd += tx.totalAmountUsd;
    monthlyOrgMap.set(ym, rec);
  }
  const monthlyOrgSeries = Array.from(monthlyOrgMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-18)
    .map(([month, v]) => ({
      month,
      merchUsd: Number(v.merchUsd.toFixed(2)),
      mangaUsd: Number(v.mangaUsd.toFixed(2)),
      animeUsd: Number(v.animeUsd.toFixed(2)),
    }));

  return {
    dataMode,
    dwAvailable,
    waterfall: {
      grossRealizedUsd,
      cogsUsd: Number(cogsUsd.toFixed(2)),
      opExUsd: Number(opExUsd.toFixed(2)),
      returnsRefundsUsd: Number(returnsRefundsUsd.toFixed(2)),
      netProfitUsd,
      netMarginPct,
      cancelledLostUsd: Number(cancelledLostUsd.toFixed(2)),
      cancelledCount,
      returnsCount: validReturns.length,
      totalOrdersCount: distinctOrders.size,
    },
    topFranchisesPie,
    merchFranchisesPie,
    monthlyOps,
    franchiseCoverage,
    supplyHealth: {
      trackedVariantProducts,
      totalMerchProducts: merchProducts.length,
      zeroStockVariants,
      lowStockVariants,
      activePoSuppliers,
      totalRegisteredSuppliers:
        merchSuppliersCount && merchSuppliersCount > 0
          ? merchSuppliersCount
          : Math.max(activePoSuppliers, 6),
      avgSupplierLeadDays,
      onTimePoPct,
      totalPos: ops.supplierPos.length,
      avgDeliveryWaitDays,
      avgTransitDays,
    },
    audienceHealth: {
      totalPayingBuyers: customers.filter((c) => c.totalOrders > 0).length,
      crossOrgOverlapCount,
      animeTotalSubs,
      animePaidSubs,
      animeApprovedPayUsd: Number(animeApprovedPayUsd.toFixed(2)),
      animePendingPayCount,
      mangaPrintRevUsd: Number(mangaPrintRevUsd.toFixed(2)),
      mangaDigitalRevUsd: Number(mangaDigitalRevUsd.toFixed(2)),
      opExBreakdown,
    },
    stockoutRunway,
    priceImpacts: priceImpacts.slice(0, 6),
    syncDigest: {
      latestRunAt,
      archivedVersionsTotal: bronzeHistoryCount,
      recentChanges,
    },
    orgSharePie,
    yearlyPerformance,
    unitEconomics,
    catalogProductivity: {
      totalProducts: totalStoreProds,
      sellingProducts,
      unsoldProducts,
      unsoldPct,
      top10SharePct,
      mangaTotal: mangaProdList.length,
      mangaSelling,
      merchTotal: merchProdList.length,
      merchSelling,
      topItems: sortedTopProds.slice(0, 6).map((p) => ({
        ...p,
        revenueUsd: Number(p.revenueUsd.toFixed(2)),
      })),
    },
    buyerRetention: {
      totalBuyers: totalBuyerEntities,
      oneTimeBuyers,
      repeatBuyers,
      repeatRatePct:
        totalBuyerEntities > 0
          ? Number(((repeatBuyers / totalBuyerEntities) * 100).toFixed(1))
          : 0,
      repeatRevenueSharePct: Number(
        ((repeatSpent / totalBuyerSpent) * 100).toFixed(1),
      ),
      oneTimeAvgSpendUsd:
        oneTimeBuyers > 0
          ? Number((oneTimeSpent / oneTimeBuyers).toFixed(2))
          : 0,
      repeatAvgSpendUsd:
        repeatBuyers > 0 ? Number((repeatSpent / repeatBuyers).toFixed(2)) : 0,
      dormantBuyers180d,
      crossOrgOverlapCount,
    },
    dataProvenance: {
      organicItemsCount,
      simulatedItemsCount,
      simulatedSharePct: Number(
        ((simulatedItemsCount / totalTxItems) * 100).toFixed(1),
      ),
      archivedVersionsTotal: bronzeHistoryCount,
      priceChangesCount: priceImpacts.length,
    },
    monthlyOrgSeries,
  };
}
