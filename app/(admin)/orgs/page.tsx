"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OrganizationRecord } from "@/lib/types";
import {
  ArrowRight,
  Building2,
  KeyRound,
  PlugZap,
  Power,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function OrganizationsPage() {
  const { snapshot, money } = useWorkspace();
  const router = useRouter();

  const [editingOrg, setEditingOrg] = useState<OrganizationRecord | null>(null);

  const [adapterType, setAdapterType] = useState("merch_supabase");
  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [writeEnabled, setWriteEnabled] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openConnectorModal = (org: OrganizationRecord) => {
    setEditingOrg(org);
    setAdapterType(org.connector.adapterType);
    setSupabaseUrl(org.connector.supabaseUrl || "");
    setApiKey("");
    setWriteEnabled(org.connector.writeEnabled);
    setTestResult(null);
    setActionError(null);
  };

  const handleToggleStatus = async (org: OrganizationRecord) => {
    setActionError(null);
    const nextStatus = org.status === "active" ? "inactive" : "active";
    const res = await fetch("/api/orgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_status",
        id: org.id,
        slug: org.slug,
        status: nextStatus,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setActionError(data.error || "Failed to update organization status.");
      return;
    }
    router.refresh();
  };

  const handleTestConnector = async () => {
    setTestResult("Testing connection...");
    const res = await fetch("/api/orgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "test_connector",
        slug: editingOrg?.slug,
        adapterType,
        supabaseUrl,
        apiKey: apiKey || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      if (data.adapterType === "manga_supabase") {
        setTestResult(
          `Connected! Found ${data.productsFound} products, ${data.variantsFound} variants, ${data.seriesFound} series, ${data.chaptersFound} chapters. ${
            data.ordersLiveAccessible
              ? "Live orders & customer data accessible."
              : "Catalog reachable; live orders require a service role key in this connector vault."
          }`,
        );
      } else if (data.adapterType === "anime_supabase") {
        setTestResult(
          `Connected! Found ${data.titlesFound} anime titles, ${data.episodesFound} episode(s), ${data.genresFound} genres. ${
            data.subscriptionsLiveAccessible || data.favoritesLiveAccessible
              ? "Live subscriptions & payment data accessible."
              : "Catalog reachable; subscriptions & payments require a service role key in this connector vault."
          }`,
        );
      } else {
        setTestResult(
          `Connected! Found ${data.productsFound} products, ${data.variantsFound} variants. ${
            data.ordersLiveAccessible
              ? "Live orders & supplier data accessible."
              : "Catalog reachable; live orders require a service role key in this connector vault."
          }`,
        );
      }
    } else {
      setTestResult(`Connection failed: ${data.error || "Check URL/Key"}`);
    }
  };

  const handleSaveConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    setSaving(true);
    setActionError(null);
    try {
      const res = await fetch("/api/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_connector",
          id: editingOrg.id,
          slug: editingOrg.slug,
          adapterType,
          supabaseUrl,
          apiKey: apiKey || undefined,
          writeEnabled,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setTestResult(`Save failed: ${data.error || "Unable to update connector"}`);
        return;
      }
      setEditingOrg(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Business Units &amp; Connections
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your three Loxada businesses, toggle active sync status, and configure encrypted database connections.
        </p>
      </div>

      {actionError && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {snapshot.organizations.map((org) => {
          const productsCount = snapshot.products.filter(
            (p) => p.orgSlug === org.slug,
          ).length;
          const rev =
            snapshot.transactions
              .filter((t) => t.orgSlug === org.slug)
              .reduce((s, t) => s + t.totalAmountUsd, 0) +
            snapshot.subscriptionFacts
              .filter((f) => f.orgSlug === org.slug)
              .reduce((s, f) => s + f.mrrUsd, 0);

          return (
            <Card key={org.id} className="flex flex-col justify-between">
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono text-xs">
                    {org.code} • Stage {org.pipelineStage}
                  </Badge>
                  <Badge
                    variant={org.status === "active" ? "default" : "secondary"}
                  >
                    {org.status}
                  </Badge>
                </div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Building2 className="h-5 w-5 text-primary" />
                  {org.name}
                </CardTitle>
                <CardDescription>{org.businessType}</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  {org.description}
                </p>

                <div className="rounded-md border p-3 text-xs space-y-1.5 bg-muted/30">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Integration:</span>
                    <span className="font-mono font-medium">
                      {org.connector.adapterType}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Key Vault:</span>
                    <span className="font-mono">{org.connector.keyHint}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sync Mode:</span>
                    <span
                      className={
                        org.connector.writeEnabled
                          ? "text-emerald-600 font-semibold"
                          : "text-muted-foreground"
                      }
                    >
                      {org.connector.writeEnabled
                        ? "Direct Store Sync On"
                        : "Read-Only Sync"}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t">
                    <span className="text-muted-foreground">
                      {productsCount} Products
                    </span>
                    <span className="font-semibold">{money(rev)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link href={`/orgs/${org.slug}`} className="flex-1">
                    <Button className="w-full gap-1.5" size="sm">
                      Open Dashboard <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openConnectorModal(org)}
                    title="Configure Connector Vault"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggleStatus(org)}
                    title="Toggle Active/Inactive"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Configure Connector Vault Modal */}
      {editingOrg && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">
                  Connector Vault: {editingOrg.name}
                </CardTitle>
                <CardDescription>
                  API keys are encrypted at rest with AES-256-GCM server-side.
                </CardDescription>
              </div>
              <button onClick={() => setEditingOrg(null)}>
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveConnector} className="space-y-4">
                <div>
                  <Label>Integration Adapter</Label>
                  <select
                    value={adapterType}
                    onChange={(e) => setAdapterType(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="merch_supabase">
                      merch_supabase (Merchandise E-Commerce)
                    </option>
                    <option value="anime_supabase">
                      anime_supabase (Anime Streaming &amp; Subscriptions)
                    </option>
                    <option value="manga_supabase">
                      manga_supabase (Manga &amp; Light Novel Platform)
                    </option>
                  </select>
                </div>

                <div>
                  <Label>Department Supabase URL</Label>
                  <Input
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                    placeholder="https://xxxx.supabase.co"
                  />
                </div>

                <div>
                  <Label>
                    Department API Key (Publishable or Service Role Secret)
                  </Label>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      editingOrg.connector.hasKey
                        ? `Current: ${editingOrg.connector.keyHint} (leave blank to keep)`
                        : "Paste sb_publishable_... or sb_secret_..."
                    }
                  />
                </div>

                <label className="flex items-center gap-2 text-sm rounded-md border p-3 bg-muted/30">
                  <input
                    type="checkbox"
                    checked={writeEnabled}
                    onChange={(e) => setWriteEnabled(e.target.checked)}
                  />
                  <div>
                    <div className="font-medium flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                      Enable Direct Store Sync
                    </div>
                    <div className="text-xs text-muted-foreground">
                      When enabled, Superadmin catalog and inventory updates write directly to this department&apos;s Supabase database.
                    </div>
                  </div>
                </label>

                {testResult && (
                  <div className="rounded-md border p-2.5 text-xs bg-muted/50">
                    {testResult}
                  </div>
                )}

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleTestConnector}
                    className="gap-1.5"
                  >
                    <PlugZap className="h-3.5 w-3.5" /> Test Connection
                  </Button>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditingOrg(null)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? "Encrypting..." : "Save Connector"}
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
