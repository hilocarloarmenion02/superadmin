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
  mrrUsd: number;
  startedAt: string;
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
  };
}
