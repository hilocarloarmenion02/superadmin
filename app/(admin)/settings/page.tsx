"use client";

import { useWorkspace } from "@/components/loxada/admin-shell";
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
import { CurrencyCode } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SettingsPage() {
  const { snapshot, setCurrency } = useWorkspace();
  const router = useRouter();

  const [fullName, setFullName] = useState(
    snapshot.currentUser?.fullName || "Executive Admin",
  );
  const [companyName, setCompanyName] = useState(
    snapshot.settings.companyName,
  );
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    snapshot.settings.defaultCurrency,
  );
  const [usdToPhpRate, setUsdToPhpRate] = useState(
    String(snapshot.settings.usdToPhpRate),
  );
  const [etlSchedule, setEtlSchedule] = useState(
    snapshot.settings.etlSchedule,
  );
  const [dataRetentionDays, setDataRetentionDays] = useState(
    String(snapshot.settings.dataRetentionDays),
  );
  const [piiMaskingEnabled, setPiiMaskingEnabled] = useState(
    snapshot.settings.piiMaskingEnabled,
  );
  const [auditLoggingEnabled, setAuditLoggingEnabled] = useState(
    snapshot.settings.auditLoggingEnabled,
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          companyName,
          defaultCurrency,
          usdToPhpRate: Number(usdToPhpRate),
          etlSchedule,
          dataRetentionDays: Number(dataRetentionDays),
          piiMaskingEnabled,
          auditLoggingEnabled,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCurrency(defaultCurrency);
        setMessage("System settings & governance preferences saved.");
        router.refresh();
      } else {
        setMessage(`Error: ${data.error || "Failed to save settings"}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          System &amp; Privacy Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure company name, display currency, data refresh schedule, and customer privacy preferences.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Company &amp; Portal Preferences</CardTitle>
          <CardDescription>
            Signed in as {snapshot.currentUser?.email} (
            {snapshot.currentUser?.role})
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Executive Name</Label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <Label>Company Name</Label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Default Display Currency</Label>
                <select
                  value={defaultCurrency}
                  onChange={(e) =>
                    setDefaultCurrency(e.target.value as CurrencyCode)
                  }
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="PHP">PHP (₱)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
              <div>
                <Label>USD → PHP Exchange Rate</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={usdToPhpRate}
                  onChange={(e) => setUsdToPhpRate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Data Refresh Schedule</Label>
                <select
                  value={etlSchedule}
                  onChange={(e) => setEtlSchedule(e.target.value)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <option value="hourly">Every Hour</option>
                  <option value="daily_0200">Nightly (02:00 UTC)</option>
                  <option value="manual_only">Manual Refresh Only</option>
                </select>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Enforced automatically by the scheduled Vercel background sync.
                </p>
              </div>
              <div>
                <Label>History Retention (Days)</Label>
                <Input
                  type="number"
                  min={30}
                  value={dataRetentionDays}
                  onChange={(e) => setDataRetentionDays(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={piiMaskingEnabled}
                  onChange={(e) => setPiiMaskingEnabled(e.target.checked)}
                />
                <span>
                  Hide customer email addresses by default in Customer &amp; Analytics views
                </span>
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={auditLoggingEnabled}
                  onChange={(e) => setAuditLoggingEnabled(e.target.checked)}
                />
                <span>
                  Keep an activity log of all catalog edits and system refreshes
                </span>
              </label>
            </div>

            {message && (
              <div className="rounded-md border p-3 text-xs bg-muted/40">
                {message}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
