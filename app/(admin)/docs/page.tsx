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
import {
  ArrowUpRight,
  BarChart3,
  Check,
  Copy,
  Database,
  FileCode2,
  FileText,
  GitBranch,
  Layers,
  Layout,
  Network,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type DocTab = "superadmin_doc" | "erd" | "dfd" | "dimensional" | "architecture" | "figma";

const TABS: {
  id: DocTab;
  label: string;
  file: string;
  icon: typeof Network;
}[] = [
  {
    id: "superadmin_doc",
    label: "Updated Superadmin Doc",
    file: "docs/SUPERADMIN_COMPONENT_DOC.md",
    icon: FileText,
  },
  { id: "erd", label: "ERD", file: "docs/ERD.md", icon: Network },
  { id: "dfd", label: "DFD (L0 / L1 / L2)", file: "docs/DFD.md", icon: GitBranch },
  {
    id: "dimensional",
    label: "Snowflake & Galaxy Schema",
    file: "docs/DIMENSIONAL_MODEL.md",
    icon: Layers,
  },
  {
    id: "architecture",
    label: "ETL / BI Architecture",
    file: "docs/ETL_BI_ARCHITECTURE.md",
    icon: Database,
  },
  {
    id: "figma",
    label: "15-Screen UI Map",
    file: "docs/FIGMA_DESIGN_SPEC.md",
    icon: Layout,
  },
];

const MERCH_ERD_MERMAID = `erDiagram
    profiles {
        uuid id PK
        text full_name
        text role
        timestamptz created_at
    }
    supplier_registry {
        uuid id PK
        text supplier_code UK
        text company_name
        integer lead_time_days
        boolean is_active
    }
    products {
        bigint id PK
        text slug UK
        text name
        text series
        numeric price
        text category
        text sku UK
        boolean is_active
        uuid supplier_id FK
    }
    product_variants {
        uuid id PK
        bigint product_id FK
        text size
        integer stock
        integer reserved_stock
        integer reorder_threshold
    }
    inventory_movements {
        uuid id PK
        uuid variant_id FK
        uuid supplier_id FK
        text movement_type
        integer quantity_delta
        text reference_no
    }
    orders {
        uuid id PK
        text order_number UK
        uuid user_id FK
        text email
        text status
        text payment_status
        text payment_method
        numeric total
    }
    order_items {
        uuid id PK
        uuid order_id FK
        bigint product_id FK
        text product_name
        numeric unit_price
        integer quantity
        text selected_size
    }
    payments {
        uuid id PK
        uuid order_id FK
        text provider_ref UK
        text payment_method
        numeric amount
        text status
    }
    shipments {
        uuid id PK
        uuid order_id FK
        text carrier
        text tracking_number UK
        text shipment_status
    }
    returns {
        uuid id PK
        uuid order_id FK
        uuid order_item_id FK
        text reason
        text return_status
        numeric refund_amount
    }

    supplier_registry ||--o{ products : "supplies"
    supplier_registry ||--o{ inventory_movements : "fulfills_restock"
    products ||--o{ product_variants : "has_sizes"
    product_variants ||--o{ inventory_movements : "tracks_stock_delta"
    profiles ||--o{ orders : "places"
    orders ||--|{ order_items : "contains"
    products ||--o{ order_items : "referenced_in"
    orders ||--o{ payments : "settled_by"
    orders ||--o| shipments : "dispatched_via"
    orders ||--o{ returns : "generates"
    order_items ||--o{ returns : "returned_item"`;

const ANIME_MANGA_ERD_MERMAID = `erDiagram
    ip_titles {
        uuid id PK
        text title_slug UK
        text title_name
        text serialization_status
    }
    publications {
        uuid id PK
        uuid title_id FK
        text sku UK
        text name
        text category
        numeric price_usd
    }
    anime_series {
        uuid id PK
        text title_slug UK
        text title_name
        text source_manga_slug
        integer season_number
    }
    story_arcs {
        uuid id PK
        uuid series_id FK
        text arc_slug UK
        text arc_name
        integer arc_number
    }
    anime_characters {
        uuid id PK
        uuid series_id FK
        text character_slug UK
        text character_name
        text role_tier
    }
    watch_sessions {
        uuid id PK
        uuid user_id FK
        uuid episode_id FK
        numeric watch_duration_mins
        numeric completion_pct
        timestamptz watched_at
    }
    ip_titles ||--o{ publications : "published_as"
    anime_series ||--o{ story_arcs : "structured_into"
    anime_series ||--o{ anime_characters : "features"`;

const CONTROL_DW_ERD_MERMAID = `erDiagram
    organizations ||--|| org_connectors : "configured_with"
    etl_runs ||--o{ etl_data_quality_logs : "emits"
    superadmin_profiles ||--o{ etl_runs : "triggers"
    superadmin_profiles ||--o{ admin_audit_logs : "performs"
    superadmin_profiles ||--o{ prescriptive_decisions : "decides"

    dim_title ||--o{ dim_arc : "snowflakes_to"
    dim_title ||--o{ dim_character : "snowflakes_to"
    dim_organization ||--o{ dim_product : "scopes"
    dim_title ||--o{ dim_product : "associates"

    dim_organization ||--o{ fact_sales : "org_key"
    dim_user ||--o{ fact_sales : "user_key"
    dim_title ||--o{ fact_sales : "title_key"
    dim_product ||--o{ fact_sales : "product_key"
    dim_time ||--o{ fact_sales : "time_id"

    dim_organization ||--o{ fact_views : "org_key"
    dim_user ||--o{ fact_views : "user_key"
    dim_title ||--o{ fact_views : "title_key"
    dim_arc ||--o{ fact_views : "arc_key"
    dim_character ||--o{ fact_views : "character_key"
    dim_time ||--o{ fact_views : "time_id"

    dim_organization ||--o{ fact_subs : "org_key"
    dim_user ||--o{ fact_subs : "user_key"
    dim_time ||--o{ fact_subs : "time_id"

    dim_organization ||--o{ fact_inventory_snapshot : "org_key"
    dim_product ||--o{ fact_inventory_snapshot : "product_key"
    dim_time ||--o{ fact_inventory_snapshot : "time_id"`;

const DFD_L0_MERMAID = `flowchart LR
    EXT_ADMIN["External Entity: Executive Superadmin / Analyst"]
    EXT_MANGA["External Entity: Org A (Manga & Light Novel)"]
    EXT_ANIME["External Entity: Org B (Anime Streaming)"]
    EXT_MERCH["External Entity: Org C (Merchandise Supabase)"]
    SYS(("0.0 Loxada Superadmin & Central Data Warehouse"))

    EXT_ADMIN -->|"Auth, Catalog Edits, Vault Keys, ETL, OLAP, Decisions"| SYS
    SYS -->|"KPIs, Multi-Org Catalog, OLAP Pivots, BI Reports, Audits"| EXT_ADMIN
    EXT_MANGA -->|"Titles, Print/Digital SKUs, Orders, Reader Subs"| SYS
    EXT_ANIME -->|"Series, Arcs, Characters, Watch Facts, Stream Subs"| SYS
    EXT_MERCH -->|"Live Products, Product Variants, Orders, Profiles"| SYS
    SYS -->|"Write-Through Proxy POST/PATCH (when write_enabled)"| EXT_MERCH`;

const DFD_L1_MERMAID = `flowchart TB
    ADMIN["Executive Superadmin / Operator"]
    ORGS["Federated Org Sources (Manga / Anime / Merch Supabase)"]
    P1(("1.0 Auth & RBAC"))
    P2(("2.0 Orgs & Vault"))
    P3(("3.0 Update Central DW"))
    P4(("4.0 Catalog & Write-Through"))
    P5(("5.0 Inventory Monitor"))
    P6(("6.0 OLAP Cube Engine"))
    P7(("7.0 Mining & Decisions"))
    P8(("8.0 BI Reports & Exports"))
    P9(("9.0 Governance & Audit"))
    D1[("D1: profiles & settings")]
    D2[("D2: organizations & org_connectors")]
    D3[("D3: stg_products & stg_transactions")]
    D4[("D4: Conformed & Snowflake Dims")]
    D5[("D5: dim_product (SCD2)")]
    D6[("D6: Galaxy Facts (4 Tables)")]
    D7[("D7: etl_runs & quality_logs")]
    D8[("D8: audit_logs & decisions")]

    ADMIN --> P1 --> D1
    ADMIN --> P2 <--> D2
    ORGS --> P3
    D2 --> P3
    P3 --> D3
    P3 --> D4
    P3 --> D5
    P3 --> D6
    P3 --> D7
    ADMIN --> P4 --> ORGS
    P4 --> D3
    D3 --> P5 --> D3
    D4 --> P6
    D5 --> P6
    D6 --> P6
    D6 --> P7 <--> D8
    D6 --> P8 --> ADMIN
    ADMIN --> P9 --> D8`;

const DFD_L2_MERMAID = `flowchart LR
    D2[("D2: org_connectors Vault")]
    MERCH["Org C: Merchandise REST API"]
    ADAPT["Org A & Org B Adapters"]
    P31(("3.1 Decrypt Vault & Extract"))
    P32(("3.2 Cleanse, Dedupe & Impute SKU"))
    P33(("3.3 Upsert Staging Tables"))
    P34(("3.4 Upsert Conformed & Snowflake Dims"))
    P35(("3.5 Apply SCD Type 2 on dim_product"))
    P36(("3.6 Load Galaxy Facts & Reconcile"))
    P37(("3.7 Persist ETL Run & Quality Logs"))
    D3[("D3: stg_products & stg_transactions")]
    D4[("D4: dim_title, dim_arc, dim_character, dim_user, dim_time, dim_org")]
    D5[("D5: dim_product (SCD2)")]
    D6[("D6: fact_sales, fact_views, fact_subs, fact_inventory_snapshot")]
    D7[("D7: etl_runs & etl_data_quality_logs")]

    D2 --> P31
    MERCH --> P31
    ADAPT --> P31
    P31 --> P32 --> P33 --> D3
    P32 --> P34 --> D4
    D3 --> P35 --> D5
    D4 --> P35
    D3 --> P36 --> D6
    D4 --> P36
    D5 --> P36
    P36 --> P37 --> D7`;

const GALAXY_SNOWFLAKE_MERMAID = `flowchart LR
    subgraph Conformed["Conformed Dimensions"]
        DTIME["dim_time (time_id YYYYMMDD)"]
        DORG["dim_organization (org_key)"]
        DUSER["dim_user (user_key + rfm_segment)"]
        DTITLE["dim_title (title_key: Snowflake Root)"]
        DPROD["dim_product [SCD Type 2] (product_key)"]
    end
    subgraph Snowflake["Snowflake IP Children"]
        DARC["dim_arc (arc_key -> title_key)"]
        DCHAR["dim_character (character_key -> title_key)"]
    end
    subgraph Facts["Galaxy Fact Tables"]
        FSALES[["fact_sales"]]
        FVIEWS[["fact_views"]]
        FSUBS[["fact_subs"]]
        FINV[["fact_inventory_snapshot"]]
    end
    DTITLE --> DARC
    DTITLE --> DCHAR
    DORG --> DPROD
    DTITLE --> DPROD
    DORG --> FSALES
    DUSER --> FSALES
    DTITLE --> FSALES
    DPROD --> FSALES
    DTIME --> FSALES
    DORG --> FVIEWS
    DUSER --> FVIEWS
    DTITLE --> FVIEWS
    DARC --> FVIEWS
    DCHAR --> FVIEWS
    DTIME --> FVIEWS
    DORG --> FSUBS
    DUSER --> FSUBS
    DTIME --> FSUBS
    DORG --> FINV
    DPROD --> FINV
    DTIME --> FINV`;

const ARCH_PROXY_MERMAID = `sequenceDiagram
    actor Admin as Superadmin
    participant UI as /products/new or [id]/edit
    participant API as POST /api/products
    participant DB as org_connectors & stg_products
    participant Merch as Merchandise Supabase

    Admin->>UI: Submit product create/update
    UI->>API: POST /api/products
    API->>DB: Read org_connectors (write_enabled, encrypted_api_key)
    alt write_enabled = true & orgSlug = "merchandise"
        API->>API: decryptSecret() via AES-256-GCM
        API->>Merch: POST or PATCH /rest/v1/products
        Merch-->>API: 200/201 or RLS status
    else write_enabled = false
        Note over API: Stage locally in Superadmin DW
    end
    API->>DB: Upsert stg_products + Insert admin_audit_logs
    API-->>UI: { ok, externalId, writeThroughApplied, message }`;

const FIGMA_FLOW_MERMAID = `flowchart LR
    LAND["01. Landing (/)"] --> AUTH["02. Login (/auth/login)"]
    AUTH --> DASH["03. Dashboard (/dashboard)"]
    DASH --> ORGS["04. Organizations (/orgs)"]
    ORGS --> ORGDET["05. Org Detail (/orgs/[slug])"]
    DASH --> PROD["06. Products (/products)"]
    PROD --> PNEW["07. New Product (/products/new)"]
    PROD --> PEDIT["08. Edit Product (/products/[id]/edit)"]
    DASH --> REP["09. BI Reports (/reports)"]
    DASH --> OLAP["10. OLAP Explorer (/olap)"]
    DASH --> INS["11. Insights & Mining (/insights)"]
    DASH --> WH["12. ETL & Warehouse (/warehouse)"]
    DASH --> DOCS["13. Docs Hub (/docs)"]
    DASH -.-> OPS["14. /inventory & /transactions"]
    DASH -.-> GOV["15. /customers, /users & /settings"]`;

const SCREEN_BLUEPRINT: {
  num: string;
  name: string;
  route: string;
  href: string | null;
  status: "Live" | "API Ready";
  summary: string;
}[] = [
  {
    num: "01",
    name: "Portal Landing & Entry",
    route: "/",
    href: "/",
    status: "Live",
    summary: "Public entry hero, 3-org overview, and auto-redirect to /dashboard.",
  },
  {
    num: "02",
    name: "Superadmin Auth & Login",
    route: "/auth/login",
    href: "/auth/login",
    status: "Live",
    summary: "Supabase Auth login, sign-up, and operator profile provisioning trigger.",
  },
  {
    num: "03",
    name: "Executive Admin Dashboard",
    route: "/dashboard",
    href: "/dashboard",
    status: "Live",
    summary: "Galaxy KPI summary, revenue by org bar chart, forecast, and stock alerts.",
  },
  {
    num: "04",
    name: "Organizations & Connector Vault",
    route: "/orgs",
    href: "/orgs",
    status: "Live",
    summary: "Manage Org A/B/C, AES-256-GCM keys, write_enabled toggle, and REST tester.",
  },
  {
    num: "05",
    name: "Organization Detail & Marts",
    route: "/orgs/[slug]",
    href: "/orgs/merchandise",
    status: "Live",
    summary: "Scoped view for Manga, Anime Streaming, and Merchandise (LOXADA ACM).",
  },
  {
    num: "06",
    name: "Multi-Org Product Catalog",
    route: "/products",
    href: "/products",
    status: "Live",
    summary: "Unified catalog across all 3 divisions with live_supabase vs sandbox badges.",
  },
  {
    num: "07",
    name: "Create Product (Write-Through)",
    route: "/products/new",
    href: "/products/new",
    status: "Live",
    summary: "Creates SKU via Write-Through Proxy (POST /api/products) + staging.",
  },
  {
    num: "08",
    name: "Edit Product (SCD Type 2)",
    route: "/products/[id]/edit",
    href: "/products",
    status: "Live",
    summary: "Patches live Merchandise products when write_enabled and logs audit events.",
  },
  {
    num: "09",
    name: "Executive BI Reports (6 Marts)",
    route: "/reports",
    href: "/reports",
    status: "Live",
    summary: "Consolidated, 6 Marts, Descriptive, Predictive, Prescriptive, CSV & Print.",
  },
  {
    num: "10",
    name: "OLAP Cube Explorer",
    route: "/olap",
    href: "/olap",
    status: "Live",
    summary: "Interactive Slice, Dice, Roll-Up, Drill-Down, and Pivot cross-tab matrix.",
  },
  {
    num: "11",
    name: "Data Mining & Prescriptive Insights",
    route: "/insights",
    href: "/insights",
    status: "Live",
    summary: "RFM clusters, OLS 3-month forecast, Association Rules, and Decision Queue.",
  },
  {
    num: "12",
    name: "ETL & Central Data Warehouse",
    route: "/warehouse",
    href: "/warehouse",
    status: "Live",
    summary: "Manual ETL runner, reconciliation, quality logs, and 11-table schema map.",
  },
  {
    num: "13",
    name: "Documentation & Diagram Hub",
    route: "/docs",
    href: "/docs",
    status: "Live",
    summary: "This interactive ERD, DFD, Snowflake/Galaxy, ETL/BI, and Figma spec hub.",
  },
  {
    num: "14",
    name: "Inventory & Transactions Ops",
    route: "/inventory · /transactions",
    href: "/inventory",
    status: "Live",
    summary: "Live Merchandise variant stock adjustments and consolidated transaction ledger.",
  },
  {
    num: "15",
    name: "Governance, Users & Settings",
    route: "/customers · /users · /settings · /logout",
    href: "/settings",
    status: "Live",
    summary: "Operator RBAC (/users), PII masking & currency settings (/settings), and logout.",
  },
];

function MermaidBlock({
  title,
  subtitle,
  code,
}: {
  title: string;
  subtitle: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3 flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription className="text-xs mt-1">{subtitle}</CardDescription>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleCopy}
          className="gap-1.5 shrink-0 text-xs"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              Copied Mermaid
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Mermaid
            </>
          )}
        </Button>
      </CardHeader>
      <CardContent>
        <pre className="rounded-lg border bg-muted/50 p-4 text-xs font-mono overflow-x-auto leading-relaxed">
          <code>{code}</code>
        </pre>
      </CardContent>
    </Card>
  );
}

export default function DocsHubPage() {
  const { snapshot, currency } = useWorkspace();
  const [activeTab, setActiveTab] = useState<DocTab>("superadmin_doc");

  const liveMerchCount = snapshot.products.filter(
    (p) => p.source === "live_supabase",
  ).length;
  const latestRun = snapshot.etlRuns[0];
  const currentTabMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <FileText className="h-3.5 w-3.5" />
            <span>Governance &amp; Architecture Documentation Pack</span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {currentTabMeta.file}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Loxada DW &amp; BI Documentation Hub
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Updated Loxada Superadmin Component specification, ERDs, Level 0–2
            DFDs, Snowflake &amp; Galaxy Dimensional Modeling, and Federated
            ETL/BI Architecture.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/warehouse" className="gap-1.5">
              <Database className="h-3.5 w-3.5" />
              Warehouse &amp; ETL
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/olap" className="gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              OLAP Cube
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/insights" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Mining &amp; Insights
            </Link>
          </Button>
        </div>
      </div>

      {/* Live Workspace Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">
              Connected Organizations
            </div>
            <div className="text-xl font-bold mt-1">
              {snapshot.organizations.length} Divisions
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Live Merch SKUs: {liveMerchCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">
              Central DW Schema
            </div>
            <div className="text-xl font-bold mt-1">
              {snapshot.schemaMigrated ? "Migrated" : "Staging / Fallback"}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              7 Dimensions · 4 Galaxy Facts
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">
              Latest ETL Quality Score
            </div>
            <div className="text-xl font-bold mt-1">
              {latestRun ? `${latestRun.qualityScore}%` : "100%"}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              {latestRun
                ? `${latestRun.recordsLoaded} records loaded`
                : "Ready to run"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">
              Active Display FX
            </div>
            <div className="text-xl font-bold mt-1">{currency}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              1 USD = {snapshot.settings.usdToPhpRate} PHP
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Standard Tailwind Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors border ${
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:bg-accent hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: UPDATED SUPERADMIN COMPONENT DOC */}
      {activeTab === "superadmin_doc" && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">
                  LOXADA ENTERTAINMENTS — Super Administrator Component (Updated)
                </CardTitle>
                <CardDescription>
                  Replaces the outdated 8-page draft. Full markdown document saved at{" "}
                  <code>docs/SUPERADMIN_COMPONENT_DOC.md</code>.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => window.print()}
                className="no-print"
              >
                Print / Save PDF
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="rounded-lg border p-3.5 bg-muted/30 space-y-1.5">
                <div className="font-semibold text-sm">
                  What Was Corrected from the Outdated Draft
                </div>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>
                    <strong>3 Organizations Clarified:</strong> ORG-A Manga &amp;
                    Light Novel (Digital &amp; Print), ORG-B Anime (Streaming
                    only), ORG-C Merchandise / LOXADA ACM (Live Supabase E-Commerce).
                  </li>
                  <li>
                    <strong>RLS, RBAC &amp; Encryption Implemented:</strong> Removed
                    &ldquo;RLS not implemented&rdquo;—system enforces PostgreSQL RLS,
                    <code>superadmin_profiles</code> RBAC, PII masking, audit logs,
                    and AES-256-GCM Connector Vault.
                  </li>
                  <li>
                    <strong>SCD Type 2 Implemented:</strong> <code>dim_product</code>{" "}
                    tracks historical price/category changes via{" "}
                    <code>effective_from</code>, <code>effective_to</code>, and{" "}
                    <code>is_current</code>.
                  </li>
                  <li>
                    <strong>Expanded Star, Snowflake &amp; Galaxy DW:</strong> 7
                    dimensions (<code>dim_organization</code>, <code>dim_time</code>,{" "}
                    <code>dim_user</code>, <code>dim_title</code> →{" "}
                    <code>dim_arc</code> / <code>dim_character</code>,{" "}
                    <code>dim_product</code>) and 4 Galaxy facts (
                    <code>fact_sales</code>, <code>fact_views</code>,{" "}
                    <code>fact_subs</code>, <code>fact_inventory_snapshot</code>).
                  </li>
                  <li>
                    <strong>Unified 15-Screen Portal + BI:</strong> Combines full
                    multi-org CRUD (with configurable write-through proxy) alongside
                    OLAP, RFM clustering, OLS forecasting, and prescriptive decisions.
                  </li>
                </ul>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  ["1. Company Title", "Loxada Entertainments — Multi-Org Product Management + Central DW"],
                  ["2. Three Organizations", "ORG-A Manga & LN → ORG-B Anime Streaming → ORG-C Merchandise (Live)"],
                  ["3. Architecture", "Federated Adapters → Staging (stg_*) → ETL → Star/Snowflake/Galaxy DW"],
                  ["4. Objectives", "Central oversight, formal ERD/DFD, SCD2 DW, OLAP, and 3-tier BI"],
                  ["5. Scope & Security", "RLS, RBAC, AES-256-GCM Vault, PII Masking, Audit Log, SCD Type 2"],
                  ["6. DFD Level 0 & 1", "9 processes (1.0 Auth through 9.0 BI Reports) + D1–D6 data stores"],
                  ["7. UI Architecture", "Live 15-screen Next.js portal (no external Figma artifact required)"],
                  ["8–11. Models & ETL", "7 Dimensions + 4 Galaxy Facts loaded via /warehouse ETL runner"],
                ].map(([sec, desc]) => (
                  <div key={sec} className="rounded-md border p-3">
                    <div className="font-semibold">{sec}</div>
                    <div className="text-muted-foreground mt-0.5">{desc}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 1: ERD */}
      {activeTab === "erd" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Entity-Relationship Architecture Across 3 Orgs + Central DW
              </CardTitle>
              <CardDescription>
                Covers Org C Merchandise (10 operational tables including
                inventory movements, supplier registry, payments, shipments,
                returns), Org B Anime Streaming, Org A Manga &amp; Light Novel,
                and the Central Superadmin DW.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/orgs/merchandise" className="gap-1">
                  Inspect Org C: Merchandise <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/orgs/anime" className="gap-1">
                  Inspect Org B: Anime <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/orgs/manga" className="gap-1">
                  Inspect Org A: Manga <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/warehouse" className="gap-1">
                  Open DW Schema Explorer <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <MermaidBlock
            title="1. Org C: Merchandise (LOXADA ACM) Operational ERD"
            subtitle="products, product_variants, orders, order_items, profiles + inventory_movements, supplier_registry, payments, shipments, returns"
            code={MERCH_ERD_MERMAID}
          />
          <MermaidBlock
            title="2. Org A (Manga & Light Novel) & Org B (Anime Streaming) Operational ERD"
            subtitle="Source IP titles, publications, episodic story arcs, character spotlights, and watch sessions"
            code={ANIME_MANGA_ERD_MERMAID}
          />
          <MermaidBlock
            title="3. Superadmin Control Plane + Central DW ERD"
            subtitle="organizations, org_connectors, etl_runs, dim_* (Snowflake + SCD2), and fact_* (Galaxy)"
            code={CONTROL_DW_ERD_MERMAID}
          />
        </div>
      )}

      {/* TAB 2: DFD */}
      {activeTab === "dfd" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Data Flow Diagrams (Level 0, Level 1 &amp; Process 3.0 Explosion)
              </CardTitle>
              <CardDescription>
                Documents how data flows from the 3 federated Loxada divisions
                through Processes 1.0–9.0 and Data Stores D1–D8, with a Level 2
                breakdown of Process 3.0 (Update Central Data Warehouse).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border p-3">
                <div className="font-semibold">Processes 1.0 – 3.0</div>
                <p className="text-muted-foreground mt-1">
                  1.0 RBAC Auth · 2.0 Orgs &amp; AES-256-GCM Vault · 3.0 Central
                  DW ETL Pipeline
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-semibold">Processes 4.0 – 6.0</div>
                <p className="text-muted-foreground mt-1">
                  4.0 Catalog &amp; Write-Through Proxy · 5.0 Inventory Monitor ·
                  6.0 OLAP Cube Engine
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-semibold">Processes 7.0 – 9.0</div>
                <p className="text-muted-foreground mt-1">
                  7.0 Data Mining &amp; Decisions · 8.0 BI Reports · 9.0
                  Governance &amp; Audit Logs
                </p>
              </div>
            </CardContent>
          </Card>

          <MermaidBlock
            title="DFD Level 0 — Context Diagram (System 0.0)"
            subtitle="External entities: Superadmin/Analyst, Org A Manga, Org B Anime, Org C Merchandise"
            code={DFD_L0_MERMAID}
          />
          <MermaidBlock
            title="DFD Level 1 — Processes 1.0–9.0 & Data Stores D1–D8"
            subtitle="Full control plane, staging zone, dimensional warehouse, OLAP, mining, and audit flows"
            code={DFD_L1_MERMAID}
          />
          <MermaidBlock
            title="DFD Level 2 — Process 3.0 Explosion (Update Central Data Warehouse)"
            subtitle="Sub-processes 3.1 Extract -> 3.2 Cleanse -> 3.3 Staging -> 3.4 Conformed Dims -> 3.5 SCD2 -> 3.6 Facts -> 3.7 Quality Logs"
            code={DFD_L2_MERMAID}
          />
        </div>
      )}

      {/* TAB 3: SNOWFLAKE & GALAXY SCHEMA */}
      {activeTab === "dimensional" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Snowflake Hierarchy, Galaxy Constellation &amp; SCD Type 2
              </CardTitle>
              <CardDescription>
                Conformed dimensions unite four business-process fact tables
                while preserving IP story-arc/character granularity and
                historical product pricing.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border p-3 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Badge variant="secondary">Snowflake</Badge>
                  <span>dim_title → dim_arc &amp; dim_character</span>
                </div>
                <p className="text-muted-foreground">
                  Normalizes episodic story arcs and spotlight characters under
                  shared cross-media IP titles for Anime watch-share &amp;
                  merchandising correlation.
                </p>
              </div>
              <div className="rounded-lg border p-3 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Badge variant="secondary">SCD Type 2</Badge>
                  <span>dim_product Versioning</span>
                </div>
                <p className="text-muted-foreground">
                  Tracks historical unit prices via{" "}
                  <code>effective_from</code>, <code>effective_to</code>, and{" "}
                  <code>is_current</code> (indexed by{" "}
                  <code>idx_dim_product_current</code>).
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Galaxy Fact Grain Matrix</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Fact Table</th>
                    <th className="py-2 pr-4">Declared Grain (1 Row)</th>
                    <th className="py-2 pr-4">Conformed Dimensions</th>
                    <th className="py-2">Key Measures</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  <tr>
                    <td className="py-2 pr-4 font-mono font-medium">fact_sales</td>
                    <td className="py-2 pr-4">1 order line item per org, user, title, product version &amp; day</td>
                    <td className="py-2 pr-4">dim_org, dim_user, dim_title, dim_product, dim_time</td>
                    <td className="py-2">quantity, unit_price, total_amount</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-mono font-medium">fact_views</td>
                    <td className="py-2 pr-4">1 episodic stream record per user, title, arc, character &amp; day</td>
                    <td className="py-2 pr-4">dim_org, dim_user, dim_title, dim_arc, dim_character, dim_time</td>
                    <td className="py-2">view_count, watch_duration_mins, completion_pct</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-mono font-medium">fact_subs</td>
                    <td className="py-2 pr-4">1 subscription tier cohort per org, user &amp; day</td>
                    <td className="py-2 pr-4">dim_org, dim_user, dim_time</td>
                    <td className="py-2">subscription_count, active_count, mrr_amount</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-mono font-medium">fact_inventory_snapshot</td>
                    <td className="py-2 pr-4">1 daily stock snapshot per org &amp; SCD2 product version</td>
                    <td className="py-2 pr-4">dim_org, dim_product, dim_time</td>
                    <td className="py-2">stock_on_hand, reserved_stock, stockout_flag, inventory_value</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          <MermaidBlock
            title="Galaxy Schema + Snowflake IP Hierarchy"
            subtitle="4 Fact tables sharing conformed dimensions with dim_title snowflaking into dim_arc and dim_character"
            code={GALAXY_SNOWFLAKE_MERMAID}
          />
        </div>
      )}

      {/* TAB 4: ETL / BI ARCHITECTURE */}
      {activeTab === "architecture" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  AES-256-GCM Connector Vault
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2">
                <p>
                  <code>lib/crypto.ts</code> encrypts org API keys using a
                  256-bit key, random 12-byte IV, and GCM auth tag (
                  <code>iv:tag:cipher</code>). Only masked hints appear in UI.
                </p>
                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link href="/orgs">Configure Vault in /orgs</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <FileCode2 className="h-4 w-4 text-indigo-500" />
                  Configurable Write-Through Proxy
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2">
                <p>
                  When <code>org_connectors.write_enabled</code> is active,{" "}
                  <code>/api/products</code> dispatches{" "}
                  <code>POST</code>/<code>PATCH</code> to live Merchandise
                  Supabase with graceful RLS fallback to <code>stg_products</code>.
                </p>
                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link href="/products/new">Test in /products/new</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  OLAP &amp; Data Mining Suite
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2">
                <p>
                  <code>lib/dw/olap.ts</code> runs Slice, Dice, Roll-Up,
                  Drill-Down &amp; Pivot; <code>lib/dw/mining.ts</code> computes
                  RFM segments, 3-month OLS regression, and Association Rules.
                </p>
                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link href="/olap">Explore /olap &amp; /insights</Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                ETL Data Quality Rules (lib/dw/etl.ts &amp; connectors/merchandise.ts)
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Rule Name</th>
                    <th className="py-2 pr-4">Severity</th>
                    <th className="py-2 pr-4">Target Tables</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  <tr>
                    <td className="py-2 pr-4 font-mono">SKU_NORMALIZATION_CLEANSING</td>
                    <td className="py-2 pr-4"><Badge variant="secondary">info</Badge></td>
                    <td className="py-2 pr-4 font-mono">products</td>
                    <td className="py-2">Imputes canonical ACM-#### SKUs when source SKU is NULL.</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-mono">RLS_PRIVILEGE_GUARD</td>
                    <td className="py-2 pr-4"><Badge variant="outline">warning</Badge></td>
                    <td className="py-2 pr-4 font-mono">orders, profiles</td>
                    <td className="py-2">Detects is_admin() RLS block and links staging transactions to live products.</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-mono">SOURCE_REACHABILITY</td>
                    <td className="py-2 pr-4"><Badge variant="destructive">error</Badge></td>
                    <td className="py-2 pr-4 font-mono">products</td>
                    <td className="py-2">Logs HTTP/network failure and drops ETL quality score to 82.5%.</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-mono">DEDUPE_AND_BOUNDS_CHECK</td>
                    <td className="py-2 pr-4"><Badge variant="secondary">cleansed</Badge></td>
                    <td className="py-2 pr-4 font-mono">stg_products, stg_transactions</td>
                    <td className="py-2">Removes duplicate orgSlug:externalId keys and clamps negative price/stock to 0.</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          <MermaidBlock
            title="Write-Through Proxy & Audit Sequence"
            subtitle="Controlled remote mutation with automatic staging persistence and audit logging"
            code={ARCH_PROXY_MERMAID}
          />
        </div>
      )}

      {/* TAB 5: 15-SCREEN FIGMA SPEC */}
      {activeTab === "figma" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                15-Screen UI/UX Blueprint &amp; Live Route Map
              </CardTitle>
              <CardDescription>
                Every screen in the Loxada Figma system mapped to its Next.js
                App Router route, CSS design tokens (<code>app/globals.css</code>),
                and organization accent colors (Manga <code>#d97706</code>,
                Anime <code>#6366f1</code>, Merchandise <code>#10b981</code>).
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-4">Screen</th>
                    <th className="py-2 pr-4">Route</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Purpose</th>
                    <th className="py-2 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {SCREEN_BLUEPRINT.map((s) => (
                    <tr key={s.num}>
                      <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                        {s.num}
                      </td>
                      <td className="py-2.5 pr-4 font-medium">{s.name}</td>
                      <td className="py-2.5 pr-4 font-mono text-muted-foreground">
                        {s.route}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge
                          variant={s.status === "Live" ? "default" : "outline"}
                          className="text-[10px]"
                        >
                          {s.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {s.summary}
                      </td>
                      <td className="py-2.5 text-right">
                        {s.href ? (
                          <Link
                            href={s.href}
                            className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                          >
                            Open <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">Planned</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <MermaidBlock
            title="15-Screen Navigation & Flow Diagram"
            subtitle="Complete user journey from public landing and auth through operational catalog and BI suite"
            code={FIGMA_FLOW_MERMAID}
          />
        </div>
      )}
    </div>
  );
}
