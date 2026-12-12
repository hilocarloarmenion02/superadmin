import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, BarChart3, Building2, Database, ShieldCheck } from "lucide-react";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Suspense } from "react";

async function AuthRedirectCheck() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) {
    redirect("/dashboard");
  }
  return null;
}

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense fallback={null}>
        <AuthRedirectCheck />
      </Suspense>
      <header className="border-b px-6 py-4 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
            LX
          </div>
          <div>
            <div className="font-semibold text-sm leading-tight">
              Loxada Entertainments
            </div>
            <div className="text-xs text-muted-foreground">
              Multi-Organization Product Management &amp; Central DW
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ThemeSwitcher />
          <Link
            href="/auth/login"
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Superadmin Login
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <section className="flex-1 max-w-6xl w-full mx-auto px-6 py-16 flex flex-col justify-center gap-12">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Centralized Company Owner Control Plane &amp; BI Warehouse
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
            One Superadmin Portal across Manga, Anime Streaming, and Merchandise.
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground">
            Monitor operational catalogs, run federated ETL into a Snowflake &amp; Galaxy Data Warehouse, explore OLAP cubes, and drive descriptive, predictive, and prescriptive decisions across all three Loxada organizations.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/auth/login"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Sign in to Executive Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/auth/sign-up"
              className="inline-flex items-center gap-2 rounded-md border px-5 py-2.5 text-sm font-medium hover:bg-accent"
            >
              Create Owner Account
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-xl border bg-card p-5 space-y-2">
            <Building2 className="h-5 w-5 text-amber-500" />
            <h2 className="font-semibold">3 Connected Organizations</h2>
            <p className="text-sm text-muted-foreground">
              Org A: Manga &amp; Light Novel • Org B: Anime (Streaming) • Org C: Merchandise (Live Supabase Connected).
            </p>
          </div>
          <div className="rounded-xl border bg-card p-5 space-y-2">
            <Database className="h-5 w-5 text-indigo-500" />
            <h2 className="font-semibold">Snowflake &amp; Galaxy DW + ETL</h2>
            <p className="text-sm text-muted-foreground">
              Conformed dimensions, SCD Type 2 product history, staging quality validation, and reconciliation audits.
            </p>
          </div>
          <div className="rounded-xl border bg-card p-5 space-y-2">
            <BarChart3 className="h-5 w-5 text-emerald-500" />
            <h2 className="font-semibold">OLAP &amp; Data Mining BI</h2>
            <p className="text-sm text-muted-foreground">
              Interactive Slice/Dice/Pivot OLAP explorer, RFM clustering, association rules, and linear trend forecasting.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
