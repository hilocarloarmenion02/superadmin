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

  // 2. DESCRIPTIVE TOP FRANCHISES PIE (Realized Revenue Shares)
  const franchiseRev = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.orgSlug === "anime" || !isRealizedTransaction(tx)) continue;
    const label = tx.titleName || tx.orgName;
    franchiseRev.set(label, (franchiseRev.get(label) ?? 0) + tx.totalAmountUsd);
  }
  const sortedFranchises = Array.from(franchiseRev.entries()).sort(
    (a, b) => b[1] - a[1],
  );
  const totalPieUsd = Math.max(
    sortedFranchises.reduce((s, [, v]) => s + v, 0),
    1,
  );
  const top5 = sortedFranchises.slice(0, 5);
  const othersUsd = sortedFranchises
    .slice(5)
    .reduce((s, [, v]) => s + v, 0);
  const topFranchisesPie = [
    ...top5.map(([label, val]) => ({
      label,
      valueUsd: Number(val.toFixed(2)),
      sharePct: Number(((val / totalPieUsd) * 100).toFixed(1)),
    })),
    ...(othersUsd > 0
      ? [
          {
            label: "Other Titles & Merch",
            valueUsd: Number(othersUsd.toFixed(2)),
            sharePct: Number(((othersUsd / totalPieUsd) * 100).toFixed(1)),
          },
        ]
      : []),
  ];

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
        (avgWaitDays !== null && avgWaitDays >= 7.5) ||
        cancelReturnPct >= 15 ||
        netProfit < 0
          ? "danger"
          : (avgWaitDays !== null && avgWaitDays >= 5) || cancelReturnPct >= 8
            ? "warn"
            : "ok";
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
  for (const tx of transactions) {
    if (tx.orgSlug === "merchandise" && isRealizedTransaction(tx)) {
      const rec = ensureCov(tx.titleName);
      rec.merchRevenueUsd += tx.totalAmountUsd;
    }
  }
  const franchiseCoverage = Array.from(covMap.values())
    .sort(
      (a, b) =>
        b.merchRevenueUsd +
        b.mangaFollows * 2 +
        b.animeRating * 50 -
        (a.merchRevenueUsd + a.mangaFollows * 2 + a.animeRating * 50),
    )
    .slice(0, 10)
    .map((c) => {
      let gapNote = "Balanced presence";
      if (c.merchRevenueUsd > 5000 && c.animeEpisodes === 0) {
        gapNote = "Top Merch seller — 0 Anime episodes";
      } else if (c.mangaFollows >= 250 && c.merchRevenueUsd === 0 && c.animeEpisodes === 0) {
        gapNote = "High Manga following — 0 Anime or Merch tie-ins";
      } else if (c.animeRating >= 8 && c.merchRevenueUsd === 0) {
        gapNote = "Top-rated Anime — 0 Merch sales captured";
      } else if (c.animeRating >= 8 && c.merchRevenueUsd > 0) {
        gapNote = "Cross-channel Anime + Merch overlap";
      }
      return {
        franchise: c.display,
        mangaFollows: c.mangaFollows,
        animeRating: Number(c.animeRating.toFixed(1)),
        animeEpisodes: c.animeEpisodes,
        merchRevenueUsd: Number(c.merchRevenueUsd.toFixed(2)),
        gapNote,
      };
    });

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
    monthlyOps,
    franchiseCoverage,
    supplyHealth: {
      trackedVariantProducts,
      totalMerchProducts: merchProducts.length,
      zeroStockVariants,
      lowStockVariants,
      activePoSuppliers,
      totalRegisteredSuppliers: 6,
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
  };
}
