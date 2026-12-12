import { AdminShell } from "@/components/loxada/admin-shell";
import { getWorkspaceSnapshot } from "@/lib/dw/repository";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import React, { Suspense } from "react";

async function AdminDataGate({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect("/auth/login");
  }

  const snapshot = await getWorkspaceSnapshot();
  return <AdminShell snapshot={snapshot}>{children}</AdminShell>;
}

export default function AdminGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
          Loading Loxada Superadmin &amp; Data Warehouse...
        </div>
      }
    >
      <AdminDataGate>{children}</AdminDataGate>
    </Suspense>
  );
}
