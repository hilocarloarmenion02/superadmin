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
  Plus,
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
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [code, setCode] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [pipelineStage, setPipelineStage] = useState(1);
  const [description, setDescription] = useState("");

  const [adapterType, setAdapterType] = useState("custom_supabase");
  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [writeEnabled, setWriteEnabled] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openConnectorModal = (org: OrganizationRecord) => {
    setEditingOrg(org);
    setAdapterType(org.connector.adapterType);
    setSupabaseUrl(org.connector.supabaseUrl || "");
    setApiKey("");
    setWriteEnabled(org.connector.writeEnabled);
    setTestResult(null);
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_org",
          name,
          slug,
          code,
          businessType,
          pipelineStage,
          description,
          status: "active",
        }),
      });
      if (res.ok) {
        setCreating(false);
        setName("");
        setSlug("");
        setCode("");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (org: OrganizationRecord) => {
    const nextStatus = org.status === "active" ? "inactive" : "active";
    await fetch("/api/orgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_status",
        id: org.id,
        slug: org.slug,
        status: nextStatus,
      }),
    });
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
    const data = await res.json();
    if (data.ok) {
      if (data.adapterType === "manga_supabase") {
        setTestResult(
          `Connected! Found ${data.productsFound} products, ${data.variantsFound} variants, ${data.seriesFound} series, ${data.chaptersFound} chapters. Orders RLS accessible: ${data.ordersLiveAccessible ? "Yes" : "No (publishable key only)"}.`,
        );
      } else if (data.adapterType === "anime_supabase") {
        setTestResult(
          `Connected! Found ${data.titlesFound} anime titles, ${data.episodesFound} episode(s), ${data.genresFound} genres. Subscriptions/Favorites RLS accessible: ${data.subscriptionsLiveAccessible || data.favoritesLiveAccessible ? "Yes" : "No (publishable key only)"}.`,
        );
      } else {
        setTestResult(
          `Connected! Found ${data.productsFound} products, ${data.variantsFound} variants. Orders RLS accessible: ${data.ordersLiveAccessible ? "Yes" : "No (publishable key only)"}.`,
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
      if (res.ok) {
        setEditingOrg(null);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Organization Selection &amp; Connectors
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage the three Loxada organizations, toggle active status, and
            configure AES-256 encrypted Supabase connectors.
          </p>
        </div>
        <Button onClick={() => setCreating(true)} className="gap-1.5">
          <Plus className="h-4 w-4" /> Add Organization
        </Button>
      </div>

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
                    <span className="text-muted-foreground">Adapter:</span>
                    <span className="font-mono font-medium">
                      {org.connector.adapterType}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Key Vault:</span>
                    <span className="font-mono">{org.connector.keyHint}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Write Mode:</span>
                    <span
                      className={
                        org.connector.writeEnabled
                          ? "text-emerald-600 font-semibold"
                          : "text-muted-foreground"
                      }
                    >
                      {org.connector.writeEnabled
                        ? "Write-Through Enabled"
                        : "Read-Only ETL"}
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

      {/* Add Organization Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg">Add New Organization</CardTitle>
              <button onClick={() => setCreating(false)}>
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateOrg} className="space-y-3">
                <div>
                  <Label>Organization Name</Label>
                  <Input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Loxada Gaming Division"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Slug</Label>
                    <Input
                      required
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="gaming"
                    />
                  </div>
                  <div>
                    <Label>Code</Label>
                    <Input
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="ORG-D"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Business Type</Label>
                    <Input
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      placeholder="Mobile Games"
                    />
                  </div>
                  <div>
                    <Label>Pipeline Stage</Label>
                    <Input
                      type="number"
                      min={1}
                      value={pipelineStage}
                      onChange={(e) => setPipelineStage(Number(e.target.value))}
                    />
                  </div>
                </div>
                <div>
                  <Label>Description</Label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short description..."
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreating(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Create Organization"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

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
                  <Label>Adapter Type</Label>
                  <select
                    value={adapterType}
                    onChange={(e) => setAdapterType(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="merch_supabase">
                      merch_supabase (Live E-Commerce Schema)
                    </option>
                    <option value="anime_supabase">
                      anime_supabase (Streaming Adapter)
                    </option>
                    <option value="manga_supabase">
                      manga_supabase (Manga/LN Adapter)
                    </option>
                    <option value="custom_supabase">
                      custom_supabase (Custom Supabase Endpoint)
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
                      Enable Write-Through Proxy CRUD
                    </div>
                    <div className="text-xs text-muted-foreground">
                      When enabled, Superadmin product edits also attempt to write
                      directly to this department&apos;s Supabase database.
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
