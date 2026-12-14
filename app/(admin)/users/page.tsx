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
import { StaffUserRecord } from "@/lib/types";
import { Shield, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function UsersPage() {
  const { snapshot } = useWorkspace();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUpdateUser = async (
    u: StaffUserRecord,
    updates: Partial<Pick<StaffUserRecord, "role" | "status" | "assignedOrgSlug">>,
  ) => {
    setBusyId(u.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: u.id,
          role: updates.role ?? u.role,
          assignedOrgSlug:
            updates.assignedOrgSlug !== undefined
              ? updates.assignedOrgSlug
              : u.assignedOrgSlug,
          status: updates.status ?? u.status,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || "Failed to update team member permissions.");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Team Permissions &amp; Activity Log
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage access roles across owners, division leads, analysts, and staff, plus view recent admin activity. New operator logins are provisioned directly via Supabase Auth.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-500" />
            Operators &amp; Organization Leads ({snapshot.staffUsers.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2.5 pr-3">Name</th>
                  <th className="py-2.5 pr-3">Email</th>
                  <th className="py-2.5 pr-3">Role</th>
                  <th className="py-2.5 pr-3">Assigned Org</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.staffUsers.map((u) => {
                  const isSelf = u.id === snapshot.currentUser?.id;
                  return (
                    <tr key={u.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 font-medium">
                        {u.fullName}{" "}
                        {isSelf && (
                          <Badge variant="outline" className="ml-1 text-[10px]">
                            You
                          </Badge>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{u.email}</td>
                      <td className="py-2.5 pr-3">
                        <select
                          disabled={busyId === u.id || u.id.startsWith("staff-")}
                          value={u.role}
                          onChange={(e) =>
                            handleUpdateUser(u, {
                              role: e.target.value as StaffUserRecord["role"],
                            })
                          }
                          className="rounded border bg-background px-2 py-1 text-xs"
                        >
                          <option value="superadmin">Owner (Superadmin)</option>
                          <option value="org_admin">Division Lead</option>
                          <option value="analyst">Analyst</option>
                          <option value="staff">Staff</option>
                        </select>
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          disabled={busyId === u.id || u.id.startsWith("staff-")}
                          value={u.assignedOrgSlug || ""}
                          onChange={(e) =>
                            handleUpdateUser(u, {
                              assignedOrgSlug: e.target.value || null,
                            })
                          }
                          className="rounded border bg-background px-2 py-1 text-xs"
                        >
                          <option value="">All (Central)</option>
                          {snapshot.organizations.map((o) => (
                            <option key={o.slug} value={o.slug}>
                              {o.code} — {o.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            u.status === "active" ? "default" : "secondary"
                          }
                        >
                          {u.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            isSelf ||
                            busyId === u.id ||
                            u.id.startsWith("staff-")
                          }
                          onClick={() =>
                            handleUpdateUser(u, {
                              status:
                                u.status === "active" ? "suspended" : "active",
                            })
                          }
                        >
                          {u.status === "active" ? "Suspend" : "Activate"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Audit Log */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-500" />
            Activity &amp; Change Log
          </CardTitle>
          <CardDescription>
            Records team role updates, catalog edits, connection changes, and data refreshes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {snapshot.auditLogs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No audit events logged yet. Run an ETL sync or update settings to
              record audit events.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Entity</th>
                    <th className="py-2">Write-Through</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.auditLogs.map((log) => (
                    <tr key={log.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono text-muted-foreground">
                        {log.createdAt.slice(0, 19).replace("T", " ")}
                      </td>
                      <td className="py-2 pr-3">{log.actorEmail}</td>
                      <td className="py-2 pr-3 font-mono font-medium">
                        {log.action}
                      </td>
                      <td className="py-2 pr-3">
                        {log.entityType}
                        {log.organizationSlug ? ` (${log.organizationSlug})` : ""}
                      </td>
                      <td className="py-2">
                        <Badge
                          variant={
                            log.writeThroughApplied ? "default" : "outline"
                          }
                        >
                          {log.writeThroughApplied ? "Applied" : "Local/DW"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
