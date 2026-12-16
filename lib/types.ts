export type CurrencyCode = "PHP" | "USD";

export type OrgSlug = "manga" | "anime" | "merchandise" | string;

export interface SystemSettings {
  id: string;
  companyName: string;
  defaultCurrency: CurrencyCode;
  usdToPhpRate: number;
  etlSchedule: string;
  dataRetentionDays: number;
  piiMaskingEnabled: boolean;
  auditLoggingEnabled: boolean;
  updatedAt: string;
}

export interface OrganizationRecord {
  id: string;
  slug: string;
  code: string;
  name: string;
  businessType: string;
  pipelineStage: number;
  description: string;
  accentColor: string;
  status: "active" | "inactive";
  connector: {
    adapterType:
      | "merch_supabase"
      | "anime_supabase"
      | "manga_supabase"
      | "custom_supabase";
    supabaseUrl: string | null;
    keyHint: string;
    hasKey: boolean;
    writeEnabled: boolean;
    fieldMapping: Record<string, string>;
    lastSyncStatus: string;
    lastSyncedAt: string | null;
    lastError: string | null;
  };
}

export interface UnifiedProduct {
  id: string;
  externalId: string;
  orgSlug: string;
  orgName: string;
  sku: string;
  name: string;
  seriesTitle: string;
  category: string;
  formatOrSize: string;
  priceUsd: number;
  stockQty: number;
  reservedQty: number;
  reorderThreshold: number;
  isActive: boolean;
  source: "live_supabase" | "staging";
  updatedAt: string;
  raw?: Record<string, unknown>;
}

export interface UnifiedVariant {
  id: string;
  productId: string;
  productName: string;
  orgSlug: string;
  sku: string;
  sizeOrFormat: string;
  stock: number;
  reservedStock: number;
  reorderThreshold: number;
  unitPriceUsd: number;
  updatedAt: string;
}

export interface UnifiedTransaction {
  id: string;
  externalTxId: string;
  orgSlug: string;
  orgName: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  titleName: string;
  productName: string;
  quantity: number;
  unitPriceUsd: number;
  unitCostUsd?: number;
  editionOrSize?: string;
  totalAmountUsd: number;
  paymentMethod: string;
  paymentStatus: "paid" | "pending" | "refunded" | "failed";
  txStatus: "completed" | "processing" | "shipped" | "cancelled";
  txDate: string;
  source: "live_supabase" | "staging";
}

export interface UnifiedCustomer {
  id: string;
  name: string;
  email: string;
  primaryOrgSlug: string;
  accountType: string;
  accountStatus: "active" | "suspended";
  totalOrders: number;
  totalSpentUsd: number;
  createdAt?: string;
  lastSignInAt?: string;
  lastActivityAt: string;
  rfmSegment: "Champions" | "Loyal" | "Potential" | "At-Risk";
}

export interface EngagementFactRecord {
  id: string;
  orgSlug: "manga" | "anime";
  titleSlug: string;
  titleName: string;
  viewsCount: number;
  followsOrFavorites: number;
  episodeOrChapterCount: number;
  rating: number;
  recordedAt: string;
  source?: "live_supabase" | "staging";
}

export interface SubscriptionFactRecord {
  id: string;
  orgSlug: "anime";
  userId: string;
  subscriptionType: string;
  subscriptionCount: number;
  activeCount: number;
  expiringSoonCount?: number;
  status?: string;
  mrrUsd: number;
  startedAt: string;
  expiresAt?: string | null;
  source?: "live_supabase" | "staging";
}

export interface EtlQualityLog {
  id: string;
  organizationSlug: string;
  severity: "info" | "warning" | "error";
  ruleName: string;
  affectedTable: string;
  recordsAffected: number;
  message: string;
  createdAt: string;
}

export interface EtlRunRecord {
  id: string;
  triggerMode: "manual" | "scheduled" | "webhook";
  status: "completed" | "completed_with_warnings" | "failed";
  recordsExtracted: number;
  recordsCleansed: number;
  recordsLoaded: number;
  qualityScore: number;
  startedAt: string;
  finishedAt: string;
  logs: EtlQualityLog[];
  reconciliation: {
    sourceTotalUsd: number;
    warehouseLoadedUsd: number;
    varianceUsd: number;
    merchLiveProductsCount: number;
  };
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string | null;
  organizationSlug: string | null;
  writeThroughApplied: boolean;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface StaffUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: "superadmin" | "org_admin" | "analyst" | "staff";
  assignedOrgSlug: string | null;
  status: "active" | "suspended";
  createdAt: string;
}

export interface PrescriptiveDecision {
  id: string;
  title: string;
  category:
    | "anime_license"
    | "merchandise_drop"
    | "inventory_restock"
    | "pricing_promo";
  targetOrgSlug: string;
  supportingMetrics: Record<string, string | number>;
  recommendationText: string;
  status: "pending" | "approved" | "dismissed";
  decidedAt?: string | null;
}

export interface AssociationRule {
  antecedent: string;
  consequent: string;
  supportPct: number;
  confidencePct: number;
  lift: number;
  insight: string;
}

export interface ForecastPoint {
  period: string;
  actualUsd: number | null;
  projectedUsd: number;
  lowerBoundUsd: number;
  upperBoundUsd: number;
}

export interface ScdProductVersion {
  productKey: number;
  naturalProductId: string;
  productName: string;
  category: string;
  unitPriceUsd: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  isCurrent: boolean;
}

export interface BronzeTableStat {
  sourceSchema: "src_manga" | "src_anime" | "src_merch";
  tableName: string;
  rowCount: number;
}

export interface OperatingExpenseRecord {
  id: string;
  orgSlug: string;
  category: string;
  amountUsd: number;
  expenseDate: string;
  reference: string | null;
}

export interface ReturnRefundRecord {
  id: string;
  orgSlug: string;
  orderId: string;
  reason: string;
  status: string;
  refundAmountUsd: number;
  restock: boolean;
  createdAt: string;
}

export interface ShipmentRecord {
  id: string;
  orgSlug: string;
  orderId: string;
  orderNumber: string;
  carrier: string;
  trackingNumber: string | null;
  status: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  waitDaysTotal: number | null;
  transitDays: number | null;
}

export interface SupplierPoRecord {
  id: string;
  orgSlug: string;
  poNumber: string;
  supplierName: string;
  status: string;
  orderedAt: string;
  expectedOn: string | null;
  receivedAt: string | null;
  leadDays: number | null;
  isLate: boolean;
  totalCostUsd: number;
}

export interface InventoryMovementRecord {
  id: string;
  orgSlug: string;
  itemRef: string;
  itemName: string;
  movementType: string;
  quantityChange: number;
  reason: string;
  createdAt: string;
}

export interface OrderStatusEventRecord {
  id: string;
  orgSlug: string;
  orderId: string;
  orderNumber: string;
  fromStatus: string | null;
  toStatus: string;
  fromPaymentStatus: string | null;
  toPaymentStatus: string | null;
  reason: string | null;
  createdAt: string;
}

export interface WholeLoxadaIntelligence {
  dataMode: "warehouse" | "live";
  dwAvailable: boolean;
  waterfall: {
    grossRealizedUsd: number;
    cogsUsd: number;
    opExUsd: number;
    returnsRefundsUsd: number;
    netProfitUsd: number;
    netMarginPct: number;
    cancelledLostUsd: number;
    cancelledCount: number;
    returnsCount: number;
    totalOrdersCount: number;
  };
  topFranchisesPie: {
    label: string;
    valueUsd: number;
    sharePct: number;
  }[];
  merchFranchisesPie: {
    label: string;
    valueUsd: number;
    sharePct: number;
  }[];
  monthlyOps: {
    month: string;
    orders: number;
    avgWaitDays: number | null;
    avgLeadDays: number | null;
    cancelReturnPct: number;
    fulfilledPct: number;
    opExAndReturnsUsd: number;
    netProfitUsd: number;
    statusFlag: "ok" | "warn" | "danger";
    lossCause: "healthy" | "cancellations" | "opex_overrun";
  }[];
  franchiseCoverage: {
    franchise: string;
    mangaFollows: number;
    animeRating: number;
    animeEpisodes: number;
    merchRevenueUsd: number;
    gapNote: string;
    originType: "shared" | "merch_licensed" | "manga_orig" | "anime_orig";
  }[];
  supplyHealth: {
    trackedVariantProducts: number;
    totalMerchProducts: number;
    zeroStockVariants: number;
    lowStockVariants: number;
    activePoSuppliers: number;
    totalRegisteredSuppliers: number;
    avgSupplierLeadDays: number | null;
    onTimePoPct: number | null;
    totalPos: number;
    avgDeliveryWaitDays: number | null;
    avgTransitDays: number | null;
  };
  audienceHealth: {
    totalPayingBuyers: number;
    crossOrgOverlapCount: number;
    animeTotalSubs: number;
    animePaidSubs: number;
    animeApprovedPayUsd: number;
    animePendingPayCount: number;
    mangaPrintRevUsd: number;
    mangaDigitalRevUsd: number;
    opExBreakdown: { category: string; amountUsd: number }[];
  };
  stockoutRunway: {
    sku: string;
    productName: string;
    sizeOrFormat: string;
    stock: number;
    avgDailyUnits: number;
    estDaysLeft: number;
  }[];
  priceImpacts: {
    naturalProductId: string;
    productName: string;
    oldPriceUsd: number;
    newPriceUsd: number;
    changedAt: string;
  }[];
  syncDigest: {
    latestRunAt: string | null;
    archivedVersionsTotal: number;
    recentChanges: { table: string; count: number }[];
  };
  orgSharePie: {
    label: string;
    orgSlug: string;
    valueUsd: number;
    sharePct: number;
  }[];
  yearlyPerformance: {
    year: string;
    grossUsd: number;
    mangaUsd: number;
    merchUsd: number;
    animeUsd: number;
    netProfitUsd: number;
    orders: number;
    cancelRatePct: number;
    yoyGrowthPct: number | null;
  }[];
  unitEconomics: {
    orgSlug: string;
    orgCode: string;
    orgName: string;
    grossUsd: number;
    sharePct: number;
    cogsUsd: number;
    opExUsd: number;
    returnsUsd: number;
    netProfitUsd: number;
    netMarginPct: number;
    orderCount: number;
    cancelledCount: number;
    cancelRatePct: number;
    verdict: "good" | "watch" | "bad";
  }[];
  catalogProductivity: {
    totalProducts: number;
    sellingProducts: number;
    unsoldProducts: number;
    unsoldPct: number;
    top10SharePct: number;
    mangaTotal: number;
    mangaSelling: number;
    merchTotal: number;
    merchSelling: number;
    topItems: {
      name: string;
      orgSlug: string;
      revenueUsd: number;
      unitsSold: number;
    }[];
  };
  buyerRetention: {
    totalBuyers: number;
    oneTimeBuyers: number;
    repeatBuyers: number;
    repeatRatePct: number;
    repeatRevenueSharePct: number;
    oneTimeAvgSpendUsd: number;
    repeatAvgSpendUsd: number;
    dormantBuyers180d: number;
    crossOrgOverlapCount: number;
  };
  dataProvenance: {
    organicItemsCount: number;
    simulatedItemsCount: number;
    simulatedSharePct: number;
    archivedVersionsTotal: number;
    priceChangesCount: number;
  };
  monthlyOrgSeries: {
    month: string;
    merchUsd: number;
    mangaUsd: number;
    animeUsd: number;
  }[];
}

export interface LoxadaWorkspaceSnapshot {
  schemaMigrated: boolean;
  currentUser: {
    id: string;
    email: string;
    fullName: string;
    role: string;
  } | null;
  settings: SystemSettings;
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
  intelligence: WholeLoxadaIntelligence;
  etlRuns: EtlRunRecord[];
  auditLogs: AuditLogRecord[];
  staffUsers: StaffUserRecord[];
  decisions: PrescriptiveDecision[];
  mining: {
    associationRules: AssociationRule[];
    forecast: ForecastPoint[];
  };
  dwStats: {
    tableCounts: Record<string, number>;
    scdHistory: ScdProductVersion[];
    bronzeMigrated: boolean;
    bronzeTables: BronzeTableStat[];
    bronzeHistoryCount: number;
  };
}
