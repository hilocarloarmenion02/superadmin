"use client";

import { ThemeSwitcher } from "@/components/theme-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/currency";
import { CurrencyCode, LoxadaWorkspaceSnapshot } from "@/lib/types";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CreditCard,
  Database,
  FileSpreadsheet,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Sparkles,
  Users,
  UserSquare2,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { createContext, useContext, useState } from "react";

interface WorkspaceContextValue {
  snapshot: LoxadaWorkspaceSnapshot;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  money: (usd: number) => string;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside AdminShell");
  }
  return ctx;
}

const NAV_GROUPS = [
  {
    label: "Executive",
    items: [
      { href: "/dashboard", label: "Company Overview", icon: LayoutDashboard },
      { href: "/orgs/manga", label: "Manga & Light Novel", icon: Layers },
      { href: "/orgs/anime", label: "Anime Streaming", icon: Activity },
      { href: "/orgs/merchandise", label: "Merchandise", icon: Package },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/products", label: "Catalog & Titles", icon: Package },
      { href: "/inventory", label: "Inventory", icon: Boxes },
      { href: "/transactions", label: "Orders & Sales", icon: CreditCard },
      { href: "/customers", label: "Customers", icon: UserSquare2 },
    ],
  },
  {
    label: "Analytics & Reports",
    items: [
      { href: "/reports", label: "Executive Reports", icon: FileSpreadsheet },
      { href: "/olap", label: "Sales Breakdown", icon: BarChart3 },
      { href: "/insights", label: "Forecasts & Insights", icon: Sparkles },
    ],
  },
  {
    label: "System & Data Engineering",
    items: [
      { href: "/orgs", label: "Connections & Sync", icon: Building2 },
      { href: "/users", label: "Team & Activity Log", icon: Users },
      { href: "/warehouse", label: "Data Warehouse & ETL", icon: Database },
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/logout", label: "Sign Out", icon: LogOut },
    ],
  },
];

export function AdminShell({
  snapshot,
  children,
}: {
  snapshot: LoxadaWorkspaceSnapshot;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [currency, setCurrency] = useState<CurrencyCode>(
    snapshot.settings.defaultCurrency,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [etlRunning, setEtlRunning] = useState(false);
  const [modeSwitching, setModeSwitching] = useState(false);
  const [etlToast, setEtlToast] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const handleToggleDataMode = async (mode: "warehouse" | "live") => {
    if (mode === snapshot.intelligence.dataMode || modeSwitching) return;
    setModeSwitching(true);
    try {
      const res = await fetch("/api/data-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setModeSwitching(false);
    }
  };

  const money = (usd: number) =>
    formatMoney(usd, currency, snapshot.settings.usdToPhpRate);

  const ownerAlerts = (() => {
    const alerts: {
      id: string;
      severity: "danger" | "warn" | "info";
      title: string;
      detail: string;
      href: string;
      cta: string;
    }[] = [];

    // 1. Broken active department connectors
    for (const org of snapshot.organizations) {
      if (
        org.status === "active" &&
        (org.connector.lastSyncStatus === "error" ||
          org.connector.lastSyncStatus === "failed" ||
          Boolean(org.connector.lastError))
      ) {
        alerts.push({
          id: `conn-${org.slug}`,
          severity: "danger",
          title: `${org.name} sync error`,
          detail: org.connector.lastError || "Connector failed during latest sync.",
          href: "/orgs",
          cta: "Check Connections →",
        });
      }
    }

    // 2. Severe monthly margin / return anomalies (negative profit or >= 15% cancel/return spike)
    const anomalyMonths = [...snapshot.intelligence.monthlyOps]
      .filter((m) => m.netProfitUsd < 0 || m.cancelReturnPct >= 15)
      .reverse()
      .slice(0, 2);
    for (const m of anomalyMonths) {
      alerts.push({
        id: `month-${m.month}`,
        severity: "danger",
        title: `${m.month}: ${m.netProfitUsd < 0 ? "Net Loss" : "High Cancel/Return"} (${m.cancelReturnPct.toFixed(1)}%)`,
        detail: `Net ${money(m.netProfitUsd)} • ${money(m.opExAndReturnsUsd)} OpEx & returns across ${m.orders} orders`,
        href: "/reports",
        cta: "Inspect Monthly P&L →",
      });
    }

    // 3. Unread executive strategic suggestions (read-only advisory)
    const pendingDecisions = snapshot.decisions.filter(
      (d) => d.status === "pending",
    );
    if (pendingDecisions.length > 0) {
      alerts.push({
        id: "owner-decisions",
        severity: "warn",
        title: `${pendingDecisions.length} suggested team action${pendingDecisions.length === 1 ? "" : "s"} to review`,
        detail: pendingDecisions[0].title,
        href: "/insights",
        cta: "Open Advisory Briefs →",
      });
    }

    // 4. Imminent best-seller stockout runway (<= 21 days left)
    const urgentRunway = snapshot.intelligence.stockoutRunway.filter(
      (r) => r.estDaysLeft <= 21,
    );
    if (urgentRunway.length > 0) {
      alerts.push({
        id: "urgent-runway",
        severity: "warn",
        title: `${urgentRunway.length} fast-moving SKU${urgentRunway.length === 1 ? "" : "s"} under 21-day runway`,
        detail: `${urgentRunway[0].productName} (${urgentRunway[0].sizeOrFormat}) — ${urgentRunway[0].estDaysLeft}d left (${urgentRunway[0].stock} units)`,
        href: "/inventory",
        cta: "Open Stockout Runway →",
      });
    }

    // 5. Single-supplier procurement dependency
    const supply = snapshot.intelligence.supplyHealth;
    if (
      supply.totalRegisteredSuppliers > 1 &&
      supply.activePoSuppliers <= 1 &&
      supply.totalPos > 0
    ) {
      alerts.push({
        id: "supplier-risk",
        severity: "info",
        title: `Single-supplier PO reliance (${supply.activePoSuppliers}/${supply.totalRegisteredSuppliers} active)`,
        detail: `All ${supply.totalPos} purchase orders routed to 1 active vendor (${supply.avgSupplierLeadDays !== null ? `${supply.avgSupplierLeadDays.toFixed(1)}d` : "—"} avg lead).`,
        href: "/inventory",
        cta: "Review Supplier POs →",
      });
    }

    // 6. Pending Anime manual payment receipts blocking subscriber activation
    const pendingAnimePay =
      snapshot.intelligence.audienceHealth.animePendingPayCount;
    if (pendingAnimePay > 0) {
      alerts.push({
        id: "anime-payments",
        severity: "warn",
        title: `${pendingAnimePay} Anime payment receipt${pendingAnimePay === 1 ? "" : "s"} pending`,
        detail: "Subscriber upgrades waiting on payment verification.",
        href: "/orgs/anime",
        cta: "Open Anime Unit →",
      });
    }

    return alerts;
  })();
  const notifCount = ownerAlerts.length;

  const handleRunEtl = async () => {
    setEtlRunning(true);
    setEtlToast(null);
    try {
      const res = await fetch("/api/etl/run", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setEtlToast(
          `Data refreshed: ${data.run.recordsLoaded} items synced (${data.run.qualityScore}% health)`,
        );
        router.refresh();
      } else {
        setEtlToast(data.error || "Refresh failed");
      }
    } catch {
      setEtlToast("Network error refreshing data");
    } finally {
      setEtlRunning(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
            LX
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">LOXADA</div>
            <div className="text-[11px] text-muted-foreground">
              Owner Portal
            </div>
          </div>
        </Link>
        <button
          className="lg:hidden p-1 rounded hover:bg-accent"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/orgs" &&
                  item.href !== "/dashboard" &&
                  pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t bg-muted/30">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-bold">
            {(snapshot.currentUser?.fullName || "EA").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">
              {snapshot.currentUser?.fullName || "Executive Admin"}
            </div>
            <div className="text-[11px] text-muted-foreground truncate">
              {snapshot.currentUser?.role || "superadmin"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <WorkspaceContext.Provider
      value={{ snapshot, currency, setCurrency, money }}
    >
      <div className="min-h-screen flex bg-background text-foreground">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r bg-card sticky top-0 h-screen">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative z-10 w-64 bg-card border-r h-full">
              {sidebarContent}
            </aside>
          </div>
        )}

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                className="lg:hidden p-1.5 rounded-md border hover:bg-accent"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {snapshot.settings.companyName}
                </Badge>
                <span>•</span>
                <span
                  className="truncate"
                  title="Active products across Merchandise, Manga & Light Novel, and Anime"
                >
                  Total Catalog:{" "}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {snapshot.products
                      .filter((p) => p.source === "live_supabase")
                      .length.toLocaleString()}{" "}
                    active items
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {etlToast && (
                <span className="hidden md:inline-block text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-md border border-emerald-500/20">
                  {etlToast}
                </span>
              )}

              {snapshot.intelligence.dwAvailable && (
                <div
                  className="hidden md:flex items-center rounded-md border p-0.5 text-xs"
                  title="DW Archive = Permanent 4-year warehouse history | Live Sync = Direct pull from Merch, Manga & Anime DBs"
                >
                  <button
                    disabled={modeSwitching}
                    onClick={() => handleToggleDataMode("warehouse")}
                    title="View saved 4-year historical Data Warehouse snapshot"
                    className={`px-2 py-1 rounded ${
                      snapshot.intelligence.dataMode === "warehouse"
                        ? "bg-indigo-600 text-white font-medium"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    DW Archive
                  </button>
                  <button
                    disabled={modeSwitching}
                    onClick={() => handleToggleDataMode("live")}
                    title="Query live Merch, Manga, and Anime databases directly"
                    className={`px-2 py-1 rounded ${
                      snapshot.intelligence.dataMode === "live"
                        ? "bg-emerald-600 text-white font-medium"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Live Sync
                  </button>
                </div>
              )}

              <div className="flex items-center rounded-md border p-0.5 text-xs">
                <button
                  onClick={() => setCurrency("PHP")}
                  className={`px-2 py-1 rounded ${
                    currency === "PHP"
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  PHP ₱
                </button>
                <button
                  onClick={() => setCurrency("USD")}
                  className={`px-2 py-1 rounded ${
                    currency === "USD"
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  USD $
                </button>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={handleRunEtl}
                disabled={etlRunning}
                className="gap-1.5 text-xs"
                title="Extract all 3 department databases into Bronze mirrors, History archive, and DW tables"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${etlRunning ? "animate-spin" : ""}`}
                />
                <span className="hidden sm:inline">
                  {etlRunning ? "Syncing..." : "Sync Warehouse"}
                </span>
              </Button>

              <div className="relative">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative px-2"
                  aria-label="Executive Alerts"
                  title={
                    notifCount > 0
                      ? `${notifCount} executive alert(s) requiring attention`
                      : "Executive Alerts (0 pending)"
                  }
                >
                  <Bell className="h-4 w-4" />
                  {notifCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center px-1">
                      {notifCount}
                    </span>
                  )}
                </Button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-96 rounded-lg border bg-popover p-3 shadow-lg z-50 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Executive Alerts ({notifCount})</span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        Close
                      </button>
                    </div>
                    <div className="text-xs text-muted-foreground space-y-2 max-h-80 overflow-y-auto">
                      {ownerAlerts.map((alert) => (
                        <Link
                          key={alert.id}
                          href={alert.href}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-md border p-2.5 hover:bg-accent transition-colors space-y-1"
                        >
                          <div
                            className={`font-semibold ${
                              alert.severity === "danger"
                                ? "text-rose-600 dark:text-rose-400"
                                : alert.severity === "warn"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-foreground"
                            }`}
                          >
                            {alert.title}
                          </div>
                          <div className="text-[11px] leading-snug">
                            {alert.detail}
                          </div>
                          <div className="text-[11px] font-medium text-primary">
                            {alert.cta}
                          </div>
                        </Link>
                      ))}
                      {notifCount === 0 && (
                        <div className="py-2">
                          No executive exceptions or pending approvals. All business
                          units healthy.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <ThemeSwitcher />
            </div>
          </header>

          {!snapshot.schemaMigrated && (
            <div className="no-print border-b bg-amber-500/10 px-4 sm:px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Database setup incomplete:</strong> Central Superadmin
                  tables are not initialized yet. Live catalogs remain visible,
                  and saving changes unlocks after initial setup.
                </span>
              </div>
              <Link
                href="/warehouse#setup"
                className="font-semibold underline underline-offset-2 text-amber-800 dark:text-amber-200"
              >
                Open Setup Guide →
              </Link>
            </div>
          )}

          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}
