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
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LogoutConfirmationPage() {
  const { snapshot } = useWorkspace();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/auth/login");
    router.refresh();
  };

  return (
    <div className="max-w-md mx-auto py-12">
      <Card>
        <CardHeader>
          <div className="h-10 w-10 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mb-2">
            <LogOut className="h-5 w-5" />
          </div>
          <CardTitle>Confirm Superadmin Logout</CardTitle>
          <CardDescription>
            You are currently signed in as{" "}
            <strong>{snapshot.currentUser?.email}</strong> (
            {snapshot.currentUser?.role}).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 justify-end">
          <Link href="/dashboard">
            <Button variant="outline" disabled={signingOut}>
              Cancel &amp; Return
            </Button>
          </Link>
          <Button
            variant="destructive"
            onClick={handleSignOut}
            disabled={signingOut}
            className="gap-1.5"
          >
            <LogOut className="h-4 w-4" />
            {signingOut ? "Signing out..." : "Sign Out Now"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
